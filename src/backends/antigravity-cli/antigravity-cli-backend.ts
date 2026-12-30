import { spawn } from 'node:child_process'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { killChildGroup } from '../../runtime/process-groups.ts'
import { agentInstructions } from '../agent-definition.ts'
import {
  type AgentFailureReason,
  type AgentRequest,
  type AgentResult,
  type AgentUsage,
  type Backend,
  BackendError,
  countToolCalls,
  type FailureDetails,
  languageNote,
  startFailureReason,
  type TokenUsage,
} from '../backend.ts'
import { schemaProblem } from '../structured-output.ts'

export const AGY_MODES = ['accept-edits', 'auto', 'plan'] as const

export type AntigravityCliSettings = {
  binary: string
  concurrency: number
  mode: (typeof AGY_MODES)[number]
  skipPermissions: boolean
  language: string | null
}

export const ANTIGRAVITY_CLI_DEFAULTS: AntigravityCliSettings = {
  binary: 'agy',
  concurrency: 6,
  mode: 'accept-edits',
  skipPermissions: false,
  language: null,
}

type AgyUsage = {
  input_tokens?: number
  output_tokens?: number
  thinking_tokens?: number
  cache_read_tokens?: number
}

type StepUpdate = {
  step_index?: number
  state?: string
  step_type?: string
  tool_name?: string
}

type ResultPayload = {
  status?: string
  response?: string
  error?: string
  num_turns?: number
  structured_output?: unknown
  usage?: AgyUsage
  denied_actions?: { action?: string }[]
}

type AgyEvent = {
  event: string
  init?: { model?: string; permission_mode?: string }
  step_update?: StepUpdate
  result?: ResultPayload
}

// The line that agy writes to stderr for a failure: a canonical gRPC status and its reason.
type AgyError = { short_error?: string; status?: string; reason?: string }

const NOT_AUTHENTICATED = /authentication (required|failed)/i
const USAGE_LIMIT = [/\b429\b/, /rate[ _-]?limit/i, /quota/i, /RESOURCE_EXHAUSTED/]

export const buildArgs = (request: AgentRequest, settings: AntigravityCliSettings) => [
  '--output-format',
  'stream-json',
  '--input-format',
  'stream-json',
  ...(settings.skipPermissions ? ['--dangerously-skip-permissions'] : ['--mode', settings.mode]),
  ...(request.model ? ['--model', request.model] : []),
  ...(request.effort ? ['--effort', request.effort] : []),
  ...(request.schema ? ['--json-schema', JSON.stringify(request.schema)] : []),
]

// agy has no option for a system prompt and its --agent names its own agents, so the definition of a Claude agent goes
// before the prompt.
export const promptOf = ({ prompt, agentType, cwd }: AgentRequest, { language }: AntigravityCliSettings) => {
  const note = language ? [languageNote(language)] : []
  if (!agentType) return [...note, prompt].join('\n\n')
  const instructions = agentInstructions(agentType, cwd)
  if (instructions === undefined) throw new BackendError('error', `no agent definition found for ${agentType}`)
  return [...note, instructions, prompt].join('\n\n')
}

// With --input-format stream-json, agy runs one turn for each line of stdin and exits when stdin ends.
export const inputLine = (prompt: string) =>
  `${JSON.stringify({ event: 'user', message: { role: 'user', content: prompt } })}\n`

const eventOf = (line: string): AgyEvent | undefined => {
  try {
    const event = JSON.parse(line)
    return typeof event?.event === 'string' ? event : undefined
  } catch {
    return undefined
  }
}

// The lines that parse: a kill can cut the last one.
const eventsOf = (stdout: string) =>
  stdout.split('\n').flatMap((line) => {
    const event = eventOf(line)
    return event ? [event] : []
  })

export const agyErrorOf = (stderr: string): AgyError | undefined => {
  const line = stderr.match(/^AGY_ERROR: (.*)$/m)?.[1]
  if (line === undefined) return undefined
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

// A step_update of a command: two lines share its step_index, ACTIVE and then DONE or ERROR.
const commandStep = (event: AgyEvent | undefined) => {
  const step = event?.step_update
  return step?.step_type === 'tool' && step.tool_name === 'run_command' && step.step_index !== undefined
    ? { id: String(step.step_index), state: step.state }
    : undefined
}

const followCommands = (onCommand: NonNullable<AgentRequest['onCommand']>) => {
  const running = new Set<string>()
  let stopped = false
  return {
    line: (line: string) => {
      const step = commandStep(eventOf(line))
      if (stopped || !step) return
      if (step.state === 'ACTIVE' && !running.has(step.id)) {
        running.add(step.id)
        onCommand('start', step.id)
      } else if ((step.state === 'DONE' || step.state === 'ERROR') && running.delete(step.id)) onCommand('end', step.id)
    },
    // On abort, before the agent ends: every open command ends and later lines report nothing.
    stop: () => {
      stopped = true
      for (const id of running) onCommand('end', id)
      running.clear()
    },
  }
}

const toolCallsOf = (events: AgyEvent[]) => {
  const names = new Map<number, string>()
  for (const { step_update: step } of events) {
    if (step?.step_type === 'tool' && step.step_index !== undefined && step.tool_name)
      names.set(step.step_index, step.tool_name)
  }
  return countToolCalls([...names.values()])
}

// result.usage is the sum of every step. agy reports no cache writes and no cost.
const tokensOf = (usage: AgyUsage | undefined): TokenUsage => ({
  inputTokens: usage?.input_tokens ?? 0,
  outputTokens: (usage?.output_tokens ?? 0) + (usage?.thinking_tokens ?? 0),
  cacheReadTokens: usage?.cache_read_tokens ?? 0,
  cacheWriteTokens: 0,
  costUsd: null,
})

const permissionDenialsOf = (result: ResultPayload) =>
  countToolCalls((result.denied_actions ?? []).map(({ action }) => action ?? 'unknown'))

const usageOf = (events: AgyEvent[], result: ResultPayload, model: string | undefined): AgentUsage => {
  const tokens = tokensOf(result.usage)
  return {
    ...tokens,
    turns: result.num_turns ?? null,
    toolCalls: toolCallsOf(events),
    permissionDenials: permissionDenialsOf(result),
    models: model ? { [model]: tokens } : {},
  }
}

// agy ends every answer with a newline of its own.
const answerOf = (response: string | undefined) => (response ?? '').replace(/\n$/, '')

export class AntigravityCliBackend implements Backend {
  readonly name = 'antigravity-cli'
  readonly maxConcurrency: number
  readonly #settings: AntigravityCliSettings

  constructor(settings: AntigravityCliSettings = ANTIGRAVITY_CLI_DEFAULTS) {
    this.#settings = settings
    this.maxConcurrency = settings.concurrency
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    request.signal?.throwIfAborted()
    const prompt = promptOf(request, this.#settings)
    return new Promise((resolve, reject) => {
      const child = spawn(this.#settings.binary, buildArgs(request, this.#settings), {
        cwd: request.cwd,
        env: { ...process.env, PERIGEE_RUN_PID: String(process.pid) },
        detached: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      })
      const followCommand = request.onCommand && followCommands(request.onCommand)
      const killGroup = () => {
        followCommand?.stop()
        killChildGroup(child)
      }
      request.signal?.addEventListener('abort', killGroup, { once: true })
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
      let unfollowed = ''
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        stdout += chunk
        if (request.transcriptPath) appendFileSync(request.transcriptPath, chunk)
        if (!followCommand) return
        const lines = (unfollowed + chunk).split('\n')
        unfollowed = lines.pop() ?? ''
        for (const line of lines) followCommand.line(line)
      })
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
        stderr += chunk
      })
      let startError: Error | undefined
      child.on('error', (error) => {
        startError = error
      })
      const unclassified = (message: string, details: FailureDetails, failureReason: AgentFailureReason) => {
        // Saving the output is a help to the person, not the outcome: a path it cannot write still fails the agent,
        // never the process, which this handler of a child event would crash.
        if (request.unclassifiedPath) {
          try {
            mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
            writeFileSync(request.unclassifiedPath, stdout)
          } catch {
            // The agent fails with its own error.
          }
        }
        return new BackendError('error', message, { ...details, failureReason })
      }
      child.on('close', (code, signal) => {
        request.signal?.removeEventListener('abort', killGroup)
        if (startError) {
          reject(
            new BackendError('spawn-failed', `the agy binary was not found or could not start: ${startError.message}`, {
              failureReason: startFailureReason(startError),
            }),
          )
          return
        }
        if (request.signal?.aborted) {
          reject(request.signal.reason)
          return
        }
        const events = eventsOf(stdout)
        const mode = events.find((event) => event.event === 'init')?.init?.permission_mode
        const result = events.findLast((event) => event.event === 'result')?.result
        const details: FailureDetails = {
          ...(mode === undefined ? {} : { effectivePermissionMode: mode }),
          ...(result ? { permissionDenials: permissionDenialsOf(result) } : {}),
        }
        const agyError = agyErrorOf(stderr)
        const problem = result?.error ?? agyError?.short_error ?? stderr.trim()
        const failed = code !== 0 || !result || result.status !== 'SUCCESS'
        const quota = `${result?.error ?? ''} ${agyError?.short_error ?? ''}`
        if (
          failed &&
          (agyError?.status === 'RESOURCE_EXHAUSTED' || USAGE_LIMIT.some((pattern) => pattern.test(quota)))
        ) {
          reject(new BackendError('usage-limit', `agy reached the usage limit: ${problem}`, details))
          return
        }
        if (
          failed &&
          (agyError?.status === 'UNAUTHENTICATED' || NOT_AUTHENTICATED.test(`${result?.error} ${stderr}`))
        ) {
          // A login that fails one agent fails every agent of the run, as a missing binary does.
          reject(
            new BackendError('spawn-failed', `agy is not authenticated: ${problem}`, {
              ...details,
              failureReason: 'not-authenticated',
            }),
          )
          return
        }
        if (signal) {
          reject(unclassified(`agy was killed by ${signal}: ${stderr.trim()}`, details, 'killed'))
          return
        }
        if (failed) {
          // An AGY_ERROR carries the status that the API gave; without one, the output stays under unclassified/.
          reject(
            unclassified(
              `agy failed with exit code ${code}: ${problem}`,
              details,
              agyError ? 'api-error' : 'unclassified',
            ),
          )
          return
        }
        const model = events.find((event) => event.event === 'init')?.init?.model ?? request.model
        // A schema that accepts anything also accepts a missing value, which is not an answer.
        const schemaError =
          request.schema &&
          (result.structured_output === undefined
            ? 'agy gave no structured_output'
            : schemaProblem(request.schema, result.structured_output))
        if (schemaError) {
          reject(new BackendError('schema-mismatch', `agy output does not match the schema: ${schemaError}`, details))
          return
        }
        resolve({
          output: request.schema ? result.structured_output : answerOf(result.response),
          usage: usageOf(events, result, model),
          ...(mode === undefined ? {} : { effectivePermissionMode: mode }),
        })
      })
      // An agy that exits before it reads stdin closes the pipe: the close handler names that failure.
      child.stdin.on('error', () => {})
      child.stdin.end(inputLine(prompt))
    })
  }
}
