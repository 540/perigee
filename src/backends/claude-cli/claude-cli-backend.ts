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
  type FailureDetails,
  NO_TOKENS,
  startFailureReason,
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
  permission_denials?: unknown
  api_error_status?: number | null
}

export type ClaudeCliSettings = {
  binary: string
  auth: 'subscription' | 'api-key'
  concurrency: number
  permissionMode: string
  disallowedTools: string[]
  settingSources: string[] | null
  language: string | null
}

export const CLAUDE_CLI_DEFAULTS: ClaudeCliSettings = {
  binary: 'claude',
  auth: 'subscription',
  concurrency: 6,
  permissionMode: 'acceptEdits',
  disallowedTools: ['Workflow', 'ScheduleWakeup', 'CronCreate', 'CronDelete', 'RemoteTrigger'],
  settingSources: null,
  language: null,
}

export const SETTING_SOURCES = ['user', 'project', 'local']

const API_KEY_VARIABLES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']

const authEnv = (settings: ClaudeCliSettings) =>
  settings.auth === 'subscription'
    ? Object.fromEntries(Object.entries(process.env).filter(([name]) => !API_KEY_VARIABLES.includes(name)))
    : process.env

const buildEnv = (settings: ClaudeCliSettings) => ({ ...authEnv(settings), PERIGEE_RUN_PID: String(process.pid) })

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
  JSON.stringify({ outputStyle: 'default', ...(settings.language ? { language: settings.language } : {}) }),
  ...(settings.settingSources ? ['--setting-sources', settings.settingSources.join(',')] : []),
  '--disallowedTools',
  ...settings.disallowedTools,
  ...(request.schema ? ['--json-schema', JSON.stringify(request.schema)] : []),
  ...(request.model ? ['--model', request.model] : []),
  ...(request.effort ? ['--effort', request.effort] : []),
  ...(request.agentType ? ['--agent', request.agentType] : []),
  ...agentDefinitionArgs(request),
]

type ContentBlock = { type: 'tool_use'; id: string; name: string } | { type: 'text' | 'thinking' }

type RateLimitWindow = { status?: unknown; resetsAt?: unknown }

type StreamEvent = {
  type: string
  rate_limit_info?: RateLimitWindow & { unifiedWindows?: Record<string, RateLimitWindow> }
  message?: { content: ContentBlock[] }
  // Set by claude on the assistant message it makes up for an API error, such as authentication_failed.
  error?: unknown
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

type TaskEvent = {
  type?: unknown
  subtype?: unknown
  task_id?: unknown
  task_type?: unknown
  is_backgrounded?: unknown
  patch?: { status?: unknown; is_backgrounded?: unknown }
}

type StreamLine = TaskEvent & { type: string }

const streamLineOf = (line: string): StreamLine | undefined => {
  try {
    const event: TaskEvent | null = JSON.parse(line)
    return typeof event?.type === 'string' ? { ...event, type: event.type } : undefined
  } catch {
    return undefined
  }
}

type TaskKind = 'command' | 'background-command' | 'delegation'

const startedTaskKind = (event: TaskEvent): TaskKind | undefined => {
  if (event.task_type === 'local_bash') return event.is_backgrounded === false ? 'command' : 'background-command'
  return event.task_type === 'local_agent' || event.task_type === 'local_workflow' ? 'delegation' : undefined
}

const endsTask = (event: TaskEvent) =>
  event.subtype === 'task_notification' ||
  (event.subtype === 'task_updated' && typeof event.patch?.status === 'string' && event.patch.status !== 'running')

// claude writes nothing while it waits for a command. It waits for a command in the foreground: task_started of a
// local_bash that is not backgrounded, until its task_notification or a task_updated that ends it. It also waits for
// a command in the background once its turn has ended (a result with no assistant nor user line after it) while no
// delegation (local_agent, local_workflow) is open: claude -p waits for its background tasks before it exits. An open
// delegation never counts as waiting, so a hung subagent still shows as silence.
const followCommands = (onCommand: NonNullable<AgentRequest['onCommand']>) => {
  const tasks = new Map<string, TaskKind>()
  const waited = new Set<string>()
  let turnEnded = false
  const follow = (event: StreamLine) => {
    if (event.type === 'result') turnEnded = true
    else if (event.type === 'assistant' || event.type === 'user') turnEnded = false
    else if (event.type !== 'system' || typeof event.task_id !== 'string') return
    else if (event.subtype === 'task_started') {
      const kind = startedTaskKind(event)
      if (kind) tasks.set(event.task_id, kind)
    } else if (endsTask(event)) tasks.delete(event.task_id)
    else if (event.patch?.is_backgrounded === true && tasks.get(event.task_id) === 'command')
      tasks.set(event.task_id, 'background-command')
  }
  const waitsFor = (kind: TaskKind, delegating: boolean) =>
    kind === 'command' || (kind === 'background-command' && turnEnded && !delegating)
  return (line: string) => {
    const event = streamLineOf(line)
    if (event === undefined) return
    follow(event)
    const delegating = [...tasks.values()].includes('delegation')
    for (const commandId of waited) {
      const kind = tasks.get(commandId)
      if (kind && waitsFor(kind, delegating)) continue
      waited.delete(commandId)
      onCommand('end', commandId)
    }
    for (const [commandId, kind] of tasks) {
      if (waited.has(commandId) || !waitsFor(kind, delegating)) continue
      waited.add(commandId)
      onCommand('start', commandId)
    }
  }
}

const isResult = (event: StreamEvent): event is StreamEvent & ResultEvent => event.type === 'result'

// The result of the last turn: an agent that goes on after waiting for a task prints one per turn.
const lastResult = (events: StreamEvent[]) => events.filter(isResult).at(-1)

const isUsageLimit = (event: StreamEvent) =>
  event.type === 'rate_limit_event' && event.rate_limit_info?.status === 'rejected'

// resetsAt is in seconds. A rejected window resets at its own resetsAt; the latest of them lifts the limit.
const retryAtOf = (info: NonNullable<StreamEvent['rate_limit_info']>) => {
  const rejected = Object.values(info.unifiedWindows ?? {}).filter((window) => window.status === 'rejected')
  const resets = [info, ...rejected].map((window) => window.resetsAt).filter((at) => typeof at === 'number')
  return resets.length === 0 ? {} : { retryAt: new Date(Math.max(...resets) * 1000).toISOString() }
}

type AgentStreamEvent = StreamEvent & { parent_tool_use_id?: unknown; api_error_status?: unknown }

// The authentication_failed that claude puts on an assistant message of the agent itself, not of a subagent.
const authenticationFailures = (events: AgentStreamEvent[]) =>
  events.filter(
    (event) => event.type === 'assistant' && event.error === 'authentication_failed' && !event.parent_tool_use_id,
  )

// Not authenticated: an HTTP 401, or an authentication_failed with no HTTP status, which claude gives before any call
// when it has no session. claude also flags other answers with authentication_failed, such as a 403 of a proxy: those
// are API errors.
const isNotAuthenticated = (events: AgentStreamEvent[], result: ResultEvent | undefined) =>
  result?.api_error_status === 401 ||
  authenticationFailures(events).some(
    (event) =>
      event.api_error_status === undefined || event.api_error_status === null || event.api_error_status === 401,
  )

const notAuthenticated = (events: StreamEvent[], details: FailureDetails, stderr: string) => {
  const result = lastResult(events)
  // A login that fails one agent fails every agent of the run, as a missing binary does.
  return new BackendError('spawn-failed', `claude -p is not authenticated: ${result?.result ?? stderr.trim()}`, {
    ...details,
    failureReason: 'not-authenticated',
  })
}

// The lines that parse, for an output cut by a kill.
const wholeEvents = (stdout: string): StreamEvent[] =>
  stdout.split('\n').flatMap((line) => {
    try {
      const event = JSON.parse(line)
      return typeof event?.type === 'string' ? [event] : []
    } catch {
      return []
    }
  })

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

const toolNameOf = (denial: unknown) =>
  typeof denial === 'object' && denial !== null && 'tool_name' in denial ? denial.tool_name : undefined

const toolUseIdOf = (denial: unknown) =>
  typeof denial === 'object' && denial !== null && 'tool_use_id' in denial ? denial.tool_use_id : undefined

const deniedToolUses = (results: ResultEvent[]) => {
  const denials = new Map<unknown, unknown>()
  for (const result of results)
    for (const denial of Array.isArray(result.permission_denials) ? result.permission_denials : [])
      denials.set(toolUseIdOf(denial) ?? denial, denial)
  return [...denials.values()]
}

const permissionDenialsOf = (results: ResultEvent[]) =>
  countToolCalls(
    deniedToolUses(results)
      .map(toolNameOf)
      .filter((name): name is string => typeof name === 'string' && name !== ''),
  )

const usageOf = (results: ResultEvent[], events: StreamEvent[]): AgentUsage => {
  const last = results.at(-1)
  const models = Object.fromEntries(
    Object.entries(last?.modelUsage ?? {}).map(([model, usage]) => [model, tokensOf(usage)]),
  )
  return {
    ...Object.values(models).reduce(addTokens, NO_TOKENS),
    turns: results.reduce((turns, result) => turns + result.num_turns, 0),
    toolCalls: toolCallsOf(events),
    permissionDenials: permissionDenialsOf(results),
    models,
  }
}

const initOf = (line: string): { permissionMode?: unknown } | undefined => {
  try {
    const event = JSON.parse(line)
    return event?.type === 'system' && event.subtype === 'init' ? event : undefined
  } catch {
    return undefined
  }
}

// The CLI accepts manual as an alias of default, and reports default.
const reportedAs = (mode: string) => (mode === 'manual' ? 'default' : mode)

const modeMismatch = (requested: string, effective: string | undefined) => {
  if (effective === undefined || effective === reportedAs(requested)) return undefined
  const hint =
    requested === 'auto'
      ? ': auto mode is not available on this machine (check disableAutoMode in the Claude Code settings)'
      : ''
  return new BackendError(
    'spawn-failed',
    `claude started in permission mode "${effective}" instead of "${requested}"${hint}`,
    { effectivePermissionMode: effective, failureReason: 'permission-mode-mismatch' },
  )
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
      let pending = ''
      let initSeen = false
      let effectiveMode: string | undefined
      let modeError: BackendError | undefined
      const watchInit = (chunk: string) => {
        if (initSeen) return
        const lines = (pending + chunk).split('\n')
        pending = lines.pop() ?? ''
        const init = lines.map(initOf).find((event) => event !== undefined)
        if (!init) return
        initSeen = true
        effectiveMode = typeof init.permissionMode === 'string' ? init.permissionMode : undefined
        modeError = modeMismatch(this.#settings.permissionMode, effectiveMode)
        if (modeError) child.kill()
      }
      const followCommand = request.onCommand && followCommands(request.onCommand)
      let unfollowed = ''
      const watchCommands = (chunk: string) => {
        if (!followCommand) return
        const lines = (unfollowed + chunk).split('\n')
        unfollowed = lines.pop() ?? ''
        for (const line of lines) followCommand(line)
      }
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (request.transcriptPath) appendFileSync(request.transcriptPath, chunk)
        watchInit(chunk)
        watchCommands(chunk)
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      let startError: Error | undefined
      child.on('error', (error) => {
        startError = error
      })
      request.signal?.addEventListener('abort', killGroup, { once: true })
      const unclassified = (code: number | null, signal: NodeJS.Signals | null, details: FailureDetails) => {
        // Saving the output is a help to the person, not the outcome: a path it cannot write still fails the agent,
        // never the process, which this handler of a child event would crash.
        if (request.unclassifiedPath) {
          try {
            mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
            writeFileSync(request.unclassifiedPath, stdout)
          } catch {
            // The agent fails with its own error below.
          }
        }
        if (signal)
          return new BackendError('error', `claude -p was killed by ${signal}: ${stderr.trim()}`, {
            ...details,
            failureReason: 'killed',
          })
        return new BackendError('error', `claude -p failed with exit code ${code}: ${stderr.trim()}`, details)
      }
      child.on('close', (code, signal) => {
        request.signal?.removeEventListener('abort', killGroup)
        if (startError) {
          reject(
            new BackendError(
              'spawn-failed',
              `the claude binary was not found or could not start: ${startError.message}`,
              { failureReason: startFailureReason(startError) },
            ),
          )
          return
        }
        if (modeError) {
          // perigee kills claude on its init, before it calls the model, as it always did. A claude with no session
          // writes its authentication_failed and its result before it dies, without calling anything, and that is
          // what the person has to fix first.
          const events = wholeEvents(stdout)
          if (isNotAuthenticated(events, lastResult(events)))
            reject(notAuthenticated(events, modeError.details, stderr))
          else reject(modeError)
          return
        }
        if (request.signal?.aborted) {
          reject(request.signal.reason)
          return
        }
        const mode = effectiveMode === undefined ? {} : { effectivePermissionMode: effectiveMode }
        const events = parseEvents(stdout)
        if (!events) {
          reject(unclassified(code, signal, mode))
          return
        }
        const results = events.filter(isResult)
        const result = results.at(-1)
        const details = { ...(result && { permissionDenials: permissionDenialsOf(results) }), ...mode }
        const limit = events.find(isUsageLimit)?.rate_limit_info
        if (limit) {
          reject(
            new BackendError('usage-limit', 'claude -p reached the subscription usage limit', {
              ...details,
              ...retryAtOf(limit),
            }),
          )
          return
        }
        const failed = code !== 0 || !result || result.is_error
        if (failed && isNotAuthenticated(events, result)) {
          reject(notAuthenticated(events, details, stderr))
          return
        }
        if (result?.is_error && (result.terminal_reason === 'api_error' || authenticationFailures(events).length > 0)) {
          reject(
            new BackendError('error', `claude -p failed with an API error: ${result.result}`, {
              ...details,
              failureReason: 'api-error',
            }),
          )
          return
        }
        if (failed) {
          reject(unclassified(code, signal, details))
          return
        }
        const problem = request.schema && schemaProblem(request.schema, result.structured_output)
        if (problem) {
          reject(new BackendError('schema-mismatch', `claude -p output does not match the schema: ${problem}`, details))
          return
        }
        resolve({
          output: request.schema ? result.structured_output : result.result,
          usage: usageOf(results, events),
          ...mode,
        })
      })
      // A claude that exits before it reads stdin closes the pipe: the close handler names that failure.
      child.stdin.on('error', () => {})
      child.stdin.end(request.prompt)
    })
  }
}
