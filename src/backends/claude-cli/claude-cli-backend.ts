import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { Ajv } from 'ajv'
import { agentsWithStructuredOutput } from '../agent-definition.ts'
import { type AgentRequest, type AgentResult, type Backend, BackendError } from '../backend.ts'

type ResultEvent = {
  type: 'result'
  is_error: boolean
  terminal_reason: string
  result: string
  structured_output?: unknown
  total_cost_usd: number
  usage: { input_tokens: number; output_tokens: number }
  modelUsage: Record<string, unknown>
}

const ajv = new Ajv({ strict: false, validateFormats: false })

export type ClaudeCliSettings = {
  binary: string
  auth: 'subscription' | 'api-key'
  concurrency: number
  permissionMode: string
  disallowedTools: string[]
}

export const CLAUDE_CLI_DEFAULTS: ClaudeCliSettings = {
  binary: 'claude',
  auth: 'subscription',
  concurrency: 6,
  permissionMode: 'acceptEdits',
  disallowedTools: ['Workflow', 'ScheduleWakeup', 'CronCreate', 'CronDelete', 'RemoteTrigger'],
}

const API_KEY_VARIABLES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']

const authEnv = (settings: ClaudeCliSettings) =>
  settings.auth === 'subscription'
    ? Object.fromEntries(Object.entries(process.env).filter(([name]) => !API_KEY_VARIABLES.includes(name)))
    : process.env

const buildEnv = (settings: ClaudeCliSettings) => ({ ...authEnv(settings), PERIGEO_RUN_PID: String(process.pid) })

const agentDefinitionArgs = ({ agentType, schema, cwd }: AgentRequest) => {
  const agents = agentType && schema ? agentsWithStructuredOutput(agentType, cwd) : undefined
  return agents ? ['--agents', agents] : []
}

const buildArgs = (request: AgentRequest, settings: ClaudeCliSettings) => [
  '-p',
  '--output-format',
  'stream-json',
  '--verbose',
  '--permission-mode',
  settings.permissionMode,
  '--no-session-persistence',
  '--settings',
  JSON.stringify({ outputStyle: 'default' }),
  '--disallowedTools',
  ...settings.disallowedTools,
  ...(request.schema ? ['--json-schema', JSON.stringify(request.schema)] : []),
  ...(request.model ? ['--model', request.model] : []),
  ...(request.effort ? ['--effort', request.effort] : []),
  ...(request.agentType ? ['--agent', request.agentType] : []),
  ...agentDefinitionArgs(request),
]

type StreamEvent = { type: string; rate_limit_info?: { status: string } }

const parseEvents = (stdout: string): StreamEvent[] | undefined => {
  try {
    return stdout
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
  } catch {
    return undefined
  }
}

const isResult = (event: StreamEvent): event is StreamEvent & ResultEvent => event.type === 'result'

const isUsageLimit = (event: StreamEvent) =>
  event.type === 'rate_limit_event' && event.rate_limit_info?.status === 'rejected'

export class ClaudeCliBackend implements Backend {
  readonly name = 'claude-cli'
  readonly maxConcurrency: number
  readonly #settings: ClaudeCliSettings

  constructor(settings: ClaudeCliSettings = CLAUDE_CLI_DEFAULTS) {
    this.#settings = settings
    this.maxConcurrency = settings.concurrency
  }

  run(request: AgentRequest): Promise<AgentResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.#settings.binary, buildArgs(request, this.#settings), {
        cwd: request.cwd,
        env: buildEnv(this.#settings),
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
      const unclassified = (code: number | null) => {
        if (request.unclassifiedPath) {
          mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
          writeFileSync(request.unclassifiedPath, stdout)
        }
        return new BackendError('error', `claude -p failed with exit code ${code}: ${stderr.trim()}`)
      }
      child.on('close', (code) => {
        if (startError) {
          reject(
            new BackendError(
              'spawn-failed',
              `the claude binary was not found or could not start: ${startError.message}`,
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
          reject(unclassified(code))
          return
        }
        if (events.some(isUsageLimit)) {
          reject(new BackendError('usage-limit', 'claude -p reached the subscription usage limit'))
          return
        }
        const result = events.find(isResult)
        if (result?.is_error && result.terminal_reason === 'api_error') {
          reject(new BackendError('error', `claude -p failed with an API error: ${result.result}`))
          return
        }
        if (code !== 0 || !result || result.is_error) {
          reject(unclassified(code))
          return
        }
        if (request.schema && !ajv.validate(request.schema, result.structured_output)) {
          reject(new BackendError('schema-mismatch', `claude -p output does not match the schema: ${ajv.errorsText()}`))
          return
        }
        resolve({
          output: request.schema ? result.structured_output : result.result,
          usage: {
            inputTokens: result.usage.input_tokens,
            outputTokens: result.usage.output_tokens,
            costUsd: result.total_cost_usd,
          },
          model: Object.keys(result.modelUsage)[0],
        })
      })
      child.stdin.end(request.prompt)
    })
  }
}
