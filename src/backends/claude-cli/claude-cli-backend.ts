import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { killChildGroup } from '../../runtime/process-groups.ts'
import { agentsWithStructuredOutput } from '../agent-definition.ts'
import {
  type AgentRequest,
  type AgentResult,
  type AgentUsage,
  addTokens,
  type Backend,
  BackendError,
  countToolCalls,
  NO_TOKENS,
  type TokenUsage,
} from '../backend.ts'
import { schemaProblem } from '../structured-output.ts'

type ModelUsage = {
  inputTokens: number
  outputTokens: number
  cacheReadInputTokens: number
  cacheCreationInputTokens: number
  costUSD: number
}

type ResultEvent = {
  type: 'result'
  is_error: boolean
  terminal_reason: string
  result: string
  structured_output?: unknown
  num_turns: number
  modelUsage: Record<string, ModelUsage>
}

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

type ContentBlock = { type: 'tool_use'; id: string; name: string } | { type: 'text' | 'thinking' }

type StreamEvent = {
  type: string
  rate_limit_info?: { status: string }
  message?: { content: ContentBlock[] }
}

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

const tokensOf = (usage: ModelUsage): TokenUsage => ({
  inputTokens: usage.inputTokens,
  outputTokens: usage.outputTokens,
  cacheReadTokens: usage.cacheReadInputTokens,
  cacheWriteTokens: usage.cacheCreationInputTokens,
  costUsd: usage.costUSD,
})

const toolCallsOf = (events: StreamEvent[]) => {
  const names = new Map<string, string>()
  for (const event of events.filter((event) => event.type === 'assistant')) {
    for (const block of event.message?.content ?? []) if (block.type === 'tool_use') names.set(block.id, block.name)
  }
  return countToolCalls([...names.values()])
}

const usageOf = (result: ResultEvent, events: StreamEvent[]): AgentUsage => {
  const models = Object.fromEntries(Object.entries(result.modelUsage).map(([model, usage]) => [model, tokensOf(usage)]))
  return {
    ...Object.values(models).reduce(addTokens, NO_TOKENS),
    turns: result.num_turns,
    toolCalls: toolCallsOf(events),
    models,
  }
}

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
      request.signal?.addEventListener('abort', killGroup, { once: true })
      const unclassified = (code: number | null) => {
        if (request.unclassifiedPath) {
          mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
          writeFileSync(request.unclassifiedPath, stdout)
        }
        return new BackendError('error', `claude -p failed with exit code ${code}: ${stderr.trim()}`)
      }
      child.on('close', (code) => {
        request.signal?.removeEventListener('abort', killGroup)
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
        const problem = request.schema && schemaProblem(request.schema, result.structured_output)
        if (problem) {
          reject(new BackendError('schema-mismatch', `claude -p output does not match the schema: ${problem}`))
          return
        }
        resolve({
          output: request.schema ? result.structured_output : result.result,
          usage: usageOf(result, events),
        })
      })
      child.stdin.end(request.prompt)
    })
  }
}
