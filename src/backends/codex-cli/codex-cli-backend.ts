import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Ajv } from 'ajv'
import { agentInstructions } from '../agent-definition.ts'
import { type AgentRequest, type AgentResult, type Backend, BackendError } from '../backend.ts'
import { strictSchema, withoutAddedNulls } from './strict-schema.ts'

type CodexEvent = {
  type: string
  message?: string
  error?: { message?: string }
  item?: { type?: string; text?: string }
  usage?: { input_tokens: number; output_tokens: number }
}

const ajv = new Ajv({ strict: false, validateFormats: false })

export type CodexCliSettings = {
  binary: string
  concurrency: number
  sandbox: 'read-only' | 'workspace-write' | 'danger-full-access'
  models: Record<string, string>
  efforts: Record<string, string>
}

export const CODEX_CLI_DEFAULTS: CodexCliSettings = {
  binary: 'codex',
  concurrency: 6,
  sandbox: 'workspace-write',
  models: { haiku: 'gpt-6.1-sol', sonnet: 'gpt-6.1-sol', opus: 'gpt-6.1-sol' },
  efforts: { max: 'xhigh' },
}

const USAGE_LIMIT = [/\b429\b/, /rate[ _-]?limit/i, /quota/i, /usage limit/i]
const SCHEMA_EXHAUSTED = /reason: max_output_tokens/

const tomlString = (text: string) => JSON.stringify(text)

const instructionArgs = ({ agentType, cwd }: AgentRequest) => {
  if (!agentType) return []
  const instructions = agentInstructions(agentType, cwd)
  if (instructions === undefined) throw new BackendError('error', `no agent definition found for ${agentType}`)
  return ['-c', `developer_instructions=${tomlString(instructions)}`]
}

const writeSchema = (schema: object) => {
  const file = join(mkdtempSync(join(tmpdir(), 'perigeo-codex-schema-')), 'schema.json')
  writeFileSync(file, JSON.stringify(strictSchema(schema)))
  return file
}

const buildArgs = (request: AgentRequest, settings: CodexCliSettings, schemaFile: string | undefined) => [
  'exec',
  '--json',
  '--color',
  'never',
  '--ephemeral',
  '--skip-git-repo-check',
  '--dangerously-bypass-hook-trust',
  '--sandbox',
  settings.sandbox,
  '-c',
  'approval_policy="never"',
  '-C',
  request.cwd,
  ...(request.model ? ['-m', settings.models[request.model] ?? request.model] : []),
  ...(request.effort
    ? ['-c', `model_reasoning_effort=${tomlString(settings.efforts[request.effort] ?? request.effort)}`]
    : []),
  ...instructionArgs(request),
  ...(schemaFile ? ['--output-schema', schemaFile] : []),
  '-',
]

const parseEvents = (stdout: string): CodexEvent[] | undefined => {
  try {
    return stdout
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
  } catch {
    return undefined
  }
}

const errorMessages = (events: CodexEvent[]) =>
  events.flatMap((event) => {
    if (event.type === 'turn.failed') return [event.error?.message || 'the turn failed']
    if (event.type === 'error') return [event.message || 'an error event']
    return []
  })

const finalMessage = (events: CodexEvent[]) => {
  let last: string | undefined
  let final: string | undefined
  for (const event of events) {
    if (event.type === 'item.completed' && event.item?.type === 'agent_message') last = event.item.text
    if (event.type === 'turn.completed') final = last
  }
  return final
}

const usageOf = (events: CodexEvent[]) =>
  events
    .filter((event) => event.type === 'turn.completed' && event.usage)
    .reduce(
      (total, { usage }) => ({
        inputTokens: total.inputTokens + (usage?.input_tokens ?? 0),
        outputTokens: total.outputTokens + (usage?.output_tokens ?? 0),
      }),
      { inputTokens: 0, outputTokens: 0 },
    )

const parseOutput = (text: string) => {
  try {
    return { ok: true as const, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false as const }
  }
}

export class CodexCliBackend implements Backend {
  readonly name = 'codex-cli'
  readonly maxConcurrency: number
  readonly #settings: CodexCliSettings

  constructor(settings: CodexCliSettings = CODEX_CLI_DEFAULTS) {
    this.#settings = settings
    this.maxConcurrency = settings.concurrency
  }

  run(request: AgentRequest): Promise<AgentResult> {
    const schemaFile = request.schema ? writeSchema(request.schema) : undefined
    const removeSchema = () => schemaFile && rmSync(dirname(schemaFile), { recursive: true, force: true })
    return this.#spawn(request, schemaFile).finally(removeSchema)
  }

  #spawn(request: AgentRequest, schemaFile: string | undefined): Promise<AgentResult> {
    const args = buildArgs(request, this.#settings, schemaFile)
    return new Promise((resolve, reject) => {
      const child = spawn(this.#settings.binary, args, {
        cwd: request.cwd,
        env: { ...process.env, PERIGEO_RUN_PID: String(process.pid) },
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      let stdout = ''
      let stderr = ''
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (request.transcriptPath) appendFileSync(request.transcriptPath, chunk)
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      let startError: Error | undefined
      child.on('error', (error) => {
        startError = error
      })
      request.signal?.addEventListener('abort', () => child.kill())
      const unclassified = (message: string) => {
        if (request.unclassifiedPath) {
          mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
          writeFileSync(request.unclassifiedPath, stdout)
        }
        return new BackendError('error', message)
      }
      child.on('close', (code) => {
        if (startError) {
          reject(
            new BackendError(
              'spawn-failed',
              `the codex binary was not found or could not start: ${startError.message}`,
            ),
          )
          return
        }
        if (request.signal?.aborted) {
          reject(request.signal.reason)
          return
        }
        const events = parseEvents(stdout)
        if (!events) {
          reject(unclassified(`codex exec failed with exit code ${code}: ${stderr.trim()}`))
          return
        }
        const errors = errorMessages(events).join(' | ')
        if (errors && USAGE_LIMIT.some((pattern) => pattern.test(errors))) {
          reject(new BackendError('usage-limit', `codex exec reached the usage limit: ${errors}`))
          return
        }
        if (request.schema && SCHEMA_EXHAUSTED.test(errors)) {
          reject(new BackendError('schema-mismatch', `codex exec found no output that matches the schema: ${errors}`))
          return
        }
        const message = finalMessage(events)
        if (code !== 0 || errors || message === undefined) {
          reject(unclassified(`codex exec failed with exit code ${code}: ${errors || stderr.trim()}`))
          return
        }
        const usage = usageOf(events)
        const model = request.model ? (this.#settings.models[request.model] ?? request.model) : 'codex-default'
        if (!request.schema) {
          resolve({ output: message, usage, model })
          return
        }
        const parsed = parseOutput(message)
        const output = parsed.ok ? withoutAddedNulls(request.schema, parsed.value) : undefined
        if (!parsed.ok || !ajv.validate(request.schema, output)) {
          reject(
            new BackendError(
              'schema-mismatch',
              `codex exec output does not match the schema: ${parsed.ok ? ajv.errorsText() : 'the final message is not JSON'}`,
            ),
          )
          return
        }
        resolve({ output, usage, model })
      })
      child.stdin.end(request.prompt)
    })
  }
}
