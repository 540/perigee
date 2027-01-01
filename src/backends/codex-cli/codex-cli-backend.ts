import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { killChildGroup } from '../../runtime/process-groups.ts'
import { agentInstructions } from '../agent-definition.ts'
import {
  type AgentRequest,
  type AgentResult,
  type AgentUsage,
  type Backend,
  BackendError,
  countToolCalls,
  languageNote,
  startFailureReason,
  type TokenUsage,
} from '../backend.ts'
import { schemaProblem } from '../structured-output.ts'
import { strictSchema, withoutAddedNulls } from './strict-schema.ts'

type CodexEvent = {
  type: string
  thread_id?: string
  message?: string
  error?: { message?: string }
  item?: { type?: string; text?: string }
  usage?: CodexUsage
}

type CodexUsage = {
  input_tokens: number
  cached_input_tokens: number
  cache_write_input_tokens: number
  output_tokens: number
}

type Exit = { stdout: string; stderr: string; code: number | null; timedOut: boolean }

type Turn = { events: CodexEvent[]; errors: string; message: string | undefined }

export type CodexCliSettings = {
  binary: string
  concurrency: number
  sandbox: 'read-only' | 'workspace-write' | 'danger-full-access'
  formatTimeoutSeconds: number
  language: string | null
}

export const CODEX_CLI_DEFAULTS: CodexCliSettings = {
  binary: 'codex',
  concurrency: 6,
  sandbox: 'workspace-write',
  formatTimeoutSeconds: 300,
  language: null,
}

export const FORMAT_ATTEMPTS = 3

// The longest delay setTimeout keeps: it fires a longer one after 1 ms.
const MAX_TIMER_MS = 2 ** 31 - 1

// Calls fire once ms have passed, in steps setTimeout keeps. Returns what cancels it.
const after = (ms: number, fire: () => void) => {
  const cancelled = new AbortController()
  const wait = (left: number) => {
    if (cancelled.signal.aborted) return
    const step = Math.min(left, MAX_TIMER_MS)
    const timer = setTimeout(() => (left > MAX_TIMER_MS ? wait(left - step) : fire()), step)
    cancelled.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }
  wait(ms)
  return () => cancelled.abort()
}

const USAGE_LIMIT = [/\b429\b/, /rate[ _-]?limit/i, /quota/i, /usage limit/i]

export const SKILL_NOTE =
  'You run under Codex, which has no tool named Skill. When an instruction names the Skill tool, for example Skill(skill: "plugin:name"), use the Codex skill with that name instead: it is the same skill, so never stop because the Skill tool is missing.'

export const FORMAT_PROMPT =
  'Return the result of the work above as one JSON object that matches the output schema. Do not run any more commands.'

export const repairPrompt = (problem: string) =>
  `Your last answer was not usable: ${problem}. Return the result of the work above as one JSON object that matches the output schema.`

const tomlString = (text: string) => JSON.stringify(text)

const developerInstructions = ({ agentType, cwd }: AgentRequest, { language }: CodexCliSettings) => {
  const notes = language ? `${SKILL_NOTE}\n\n${languageNote(language)}` : SKILL_NOTE
  if (!agentType) return notes
  const instructions = agentInstructions(agentType, cwd)
  if (instructions === undefined) throw new BackendError('error', `no agent definition found for ${agentType}`)
  return `${notes}\n\n${instructions}`
}

const writeSchema = (schema: object) => {
  const file = join(mkdtempSync(join(tmpdir(), 'perigee-codex-schema-')), 'schema.json')
  writeFileSync(file, JSON.stringify(strictSchema(schema)))
  return file
}

const sessionArgs = (request: AgentRequest, settings: CodexCliSettings) => [
  '--json',
  '--skip-git-repo-check',
  '--dangerously-bypass-hook-trust',
  '-c',
  `sandbox_mode=${tomlString(settings.sandbox)}`,
  '-c',
  'approval_policy="never"',
  ...(request.model ? ['-m', request.model] : []),
  ...(request.effort ? ['-c', `model_reasoning_effort=${tomlString(request.effort)}`] : []),
  '-c',
  `developer_instructions=${tomlString(developerInstructions(request, settings))}`,
]

const workArgs = (request: AgentRequest, settings: CodexCliSettings) => [
  'exec',
  '--color',
  'never',
  '-C',
  request.cwd,
  ...sessionArgs(request, settings),
  '-',
]

const formatArgs = (request: AgentRequest, settings: CodexCliSettings, threadId: string, schemaFile: string) => [
  'exec',
  'resume',
  ...sessionArgs(request, settings),
  '--output-schema',
  schemaFile,
  threadId,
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

const threadIdOf = (events: CodexEvent[]) => events.find((event) => event.type === 'thread.started')?.thread_id

const tokensOf = (usage: CodexUsage): TokenUsage => ({
  inputTokens: usage.input_tokens - usage.cached_input_tokens - usage.cache_write_input_tokens,
  outputTokens: usage.output_tokens,
  cacheReadTokens: usage.cached_input_tokens,
  cacheWriteTokens: usage.cache_write_input_tokens,
  costUsd: null,
})

const NOT_TOOL_ITEMS = ['agent_message', 'reasoning', 'error']

const toolItemsOf = (events: CodexEvent[]) =>
  events.flatMap(({ type, item }) =>
    type === 'item.completed' && item?.type && !NOT_TOOL_ITEMS.includes(item.type) ? [item.type] : [],
  )

const threadUsageOf = (turns: Turn[]) =>
  turns.flatMap(({ events }) => events).findLast((event) => event.type === 'turn.completed' && event.usage)?.usage

const usageOf = (turns: Turn[], model: string | undefined): AgentUsage => {
  const tokens = tokensOf(threadUsageOf(turns) as CodexUsage)
  return {
    ...tokens,
    turns: null,
    toolCalls: countToolCalls(turns.flatMap(({ events }) => toolItemsOf(events))),
    models: model ? { [model]: tokens } : {},
  }
}

const parseOutput = (text: string) => {
  try {
    return { ok: true as const, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false as const }
  }
}

const formatted = (exit: Exit, turn: Turn, schema: object) => {
  if (exit.code !== 0 || turn.errors || turn.message === undefined) {
    return { ok: false as const, problem: turn.errors || `codex exec ended with exit code ${exit.code} and no answer` }
  }
  const parsed = parseOutput(turn.message)
  if (!parsed.ok) return { ok: false as const, problem: 'the answer is not JSON' }
  const output = withoutAddedNulls(schema, parsed.value)
  const problem = schemaProblem(schema, output)
  if (problem !== undefined) return { ok: false as const, problem }
  return { ok: true as const, output }
}

export class CodexCliBackend implements Backend {
  readonly name = 'codex-cli'
  readonly maxConcurrency: number
  readonly #settings: CodexCliSettings

  constructor(settings: CodexCliSettings = CODEX_CLI_DEFAULTS) {
    this.#settings = settings
    this.maxConcurrency = settings.concurrency
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    const exit = await this.#exec(workArgs(request, this.#settings), request.prompt, request)
    const work = this.#read(exit, request)
    if (exit.code !== 0 || work.errors || work.message === undefined) {
      throw this.#unclassified(
        exit,
        request,
        `codex exec failed with exit code ${exit.code}: ${work.errors || exit.stderr.trim()}`,
      )
    }
    if (!request.schema) return { output: work.message, usage: usageOf([work], request.model) }
    const threadId = threadIdOf(work.events)
    if (!threadId) throw this.#unclassified(exit, request, 'codex exec reported no thread id to resume')
    const schemaFile = writeSchema(request.schema)
    try {
      return await this.#format(request, threadId, schemaFile, work)
    } finally {
      rmSync(dirname(schemaFile), { recursive: true, force: true })
    }
  }

  async #format(request: AgentRequest, threadId: string, schemaFile: string, work: Turn) {
    const schema = request.schema as object
    const args = formatArgs(request, this.#settings, threadId, schemaFile)
    const turns = [work]
    let prompt = FORMAT_PROMPT
    let problem = ''
    for (let attempt = 0; attempt < FORMAT_ATTEMPTS; attempt++) {
      const exit = await this.#exec(args, prompt, request, this.#settings.formatTimeoutSeconds * 1000)
      if (exit.timedOut) {
        problem = `the answer took longer than ${this.#settings.formatTimeoutSeconds} s`
        prompt = repairPrompt(problem)
        continue
      }
      const turn = this.#read(exit, request)
      turns.push(turn)
      const result = formatted(exit, turn, schema)
      if (result.ok) return { output: result.output, usage: usageOf(turns, request.model) }
      problem = result.problem
      prompt = repairPrompt(problem)
    }
    throw new BackendError(
      'schema-mismatch',
      `codex exec found no output that matches the schema after ${FORMAT_ATTEMPTS} attempts: ${problem}`,
    )
  }

  #read(exit: Exit, request: AgentRequest): Turn {
    const events = parseEvents(exit.stdout)
    if (!events)
      throw this.#unclassified(exit, request, `codex exec failed with exit code ${exit.code}: ${exit.stderr.trim()}`)
    const errors = errorMessages(events).join(' | ')
    if (errors && USAGE_LIMIT.some((pattern) => pattern.test(errors))) {
      throw new BackendError('usage-limit', `codex exec reached the usage limit: ${errors}`)
    }
    return { events, errors, message: finalMessage(events) }
  }

  #unclassified(exit: Exit, request: AgentRequest, message: string) {
    if (request.unclassifiedPath) {
      mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
      writeFileSync(request.unclassifiedPath, exit.stdout)
    }
    return new BackendError('error', message)
  }

  #exec(args: string[], prompt: string, request: AgentRequest, timeoutMs?: number): Promise<Exit> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.#settings.binary, args, {
        cwd: request.cwd,
        env: { ...process.env, PERIGEE_RUN_PID: String(process.pid) },
        detached: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      const killGroup = () => killChildGroup(child)
      if (child.pid !== undefined) {
        try {
          request.onProcessGroup?.(child.pid)
        } catch (error) {
          killGroup()
          reject(error)
          return
        }
      }
      let stdout = ''
      let stderr = ''
      let timedOut = false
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
      const cancelTimer = timeoutMs
        ? after(timeoutMs, () => {
            timedOut = true
            killGroup()
          })
        : () => {}
      request.signal?.addEventListener('abort', killGroup, { once: true })
      child.on('close', (code) => {
        cancelTimer()
        request.signal?.removeEventListener('abort', killGroup)
        if (startError) {
          reject(
            new BackendError(
              'spawn-failed',
              `the codex binary was not found or could not start: ${startError.message}`,
              { failureReason: startFailureReason(startError) },
            ),
          )
          return
        }
        if (request.signal?.aborted) {
          reject(request.signal.reason)
          return
        }
        resolve({ stdout, stderr, code, timedOut })
      })
      // A codex that exits before it reads stdin closes the pipe: the close handler names that failure.
      child.stdin.on('error', () => {})
      child.stdin.end(prompt)
    })
  }
}
