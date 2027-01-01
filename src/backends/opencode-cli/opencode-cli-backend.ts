import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { killChildGroup } from '../../runtime/process-groups.ts'
import { agentInstructions } from '../agent-definition.ts'
import {
  type AgentFailureReason,
  type AgentRequest,
  type AgentResult,
  type AgentUsage,
  addTokens,
  type Backend,
  BackendError,
  countToolCalls,
  languageNote,
  NO_TOKENS,
  startFailureReason,
} from '../backend.ts'
import { schemaProblem } from '../structured-output.ts'

type StepTokens = { input: number; output: number; reasoning: number; cache: { read: number; write: number } }

type OpencodeEvent = {
  type: string
  sessionID?: string
  part?: {
    type?: string
    id?: string
    text?: string
    tool?: string
    cost?: number
    tokens?: StepTokens
  }
  error?: {
    type?: string
    message?: string
    status?: number
    response?: { body?: string; headers?: Record<string, string> }
  }
}

type Exit = { stdout: string; stderr: string; code: number | null }

type Turn = { sessionId: string | undefined; message: string | undefined; events: OpencodeEvent[] }

export type OpencodeCliSettings = {
  binary: string
  concurrency: number
  autoApprove: boolean
  variants: Record<string, string>
  language: string | null
}

export const OPENCODE_CLI_DEFAULTS: OpencodeCliSettings = {
  binary: 'opencode',
  concurrency: 6,
  autoApprove: false,
  variants: { low: 'low', medium: 'medium', high: 'high', xhigh: 'high', max: 'high' },
  language: null,
}

export const FORMAT_ATTEMPTS = 3

const USAGE_LIMIT = [/quota/i, /usage limit/i, /credit/i]

export const RATE_LIMIT_ATTEMPTS = 6

const MAX_RETRY_DELAY_MS = 30_000

export const CONTINUE_PROMPT =
  'The provider interrupted your last step with a transient error. Continue the task exactly where you stopped; do not redo work that is already done.'

// A 429 for concurrency or request rate clears in seconds; one for quota or credit does not.
class RateLimited extends Error {
  readonly retryAfterMs: number | undefined
  readonly resumable: string | undefined

  constructor(message: string, retryAfterMs: number | undefined, resumable: string | undefined) {
    super(message)
    this.retryAfterMs = retryAfterMs
    this.resumable = resumable
  }
}

const retryAfterMs = (headers: Record<string, string> | undefined) => {
  const value = Number(headers?.['retry-after'])
  return Number.isFinite(value) && value >= 0 ? value * 1000 : undefined
}

const sleep = (ms: number, signal: AbortSignal | undefined) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })

export const SKILL_NOTE =
  'You run under opencode, whose skill tool is named skill. When an instruction names the Skill tool, for example Skill(skill: "plugin:name"), call the skill tool with the part of the name after the colon instead: it is the same skill, so never stop because the Skill tool is missing.'

export const schemaInstruction = (schema: object) =>
  `When the work is done, your final answer must be one JSON object, with no Markdown fence and no text around it, that matches this JSON Schema:\n${JSON.stringify(schema)}`

export const repairPrompt = (problem: string, schema: object) =>
  `Your last answer was not usable: ${problem}. Do not run any more tools. Return the result of the work above as one JSON object, with no Markdown fence and no text around it, that matches this JSON Schema:\n${JSON.stringify(schema)}`

const agentName = (agentType: string) => `perigee-${agentType.replace(/[^A-Za-z0-9_-]/g, '-')}`

// opencode 2 only discovers AGENTS.md; claude -p also reads these, so the agent gets the same rules.
const CLAUDE_INSTRUCTIONS = ['CLAUDE.md', join('.claude', 'CLAUDE.md')]

// V1 asked before leaving the repo, which a headless run auto-rejects; V2 allows it unless a rule asks.
export const STAY_IN_REPO = { action: 'external_directory', resource: '*', effect: 'ask' }

// Read only with --standalone: the shared background service owns its config and ignores this variable.
export const configContent = ({ agentType, cwd }: AgentRequest, instructionsFile?: string) => {
  const instructions = [
    ...CLAUDE_INSTRUCTIONS.filter((file) => existsSync(join(cwd, file))),
    ...(instructionsFile ? [instructionsFile] : []),
  ]
  return JSON.stringify({
    permissions: [STAY_IN_REPO],
    ...(instructions.length ? { instructions } : {}),
    ...(agentType ? { agents: { [agentName(agentType)]: { mode: 'primary' } } } : {}),
  })
}

// An agent's own system field would replace opencode's system prompt; an instructions file is added to it.
const addedInstructions = ({ agentType, cwd }: AgentRequest, { language }: OpencodeCliSettings) => {
  const note = language ? [languageNote(language)] : []
  if (!agentType) return note[0]
  const definition = agentInstructions(agentType, cwd)
  if (definition === undefined) throw new BackendError('error', `no agent definition found for ${agentType}`)
  return [SKILL_NOTE, ...note, definition].join('\n\n')
}

const modelRef = ({ model, effort }: AgentRequest, settings: OpencodeCliSettings) => {
  if (!model) return undefined
  return effort ? `${model}#${settings.variants[effort] ?? effort}` : model
}

const runArgs = (request: AgentRequest, settings: OpencodeCliSettings, sessionId?: string) => {
  const model = modelRef(request, settings)
  return [
    'run',
    '--standalone',
    '--archived',
    '--format',
    'json',
    ...(model ? ['--model', model] : []),
    ...(request.agentType ? ['--agent', agentName(request.agentType)] : []),
    ...(settings.autoApprove ? ['--auto'] : []),
    ...(sessionId ? ['--session', sessionId] : []),
  ]
}

const workPrompt = (request: AgentRequest) => {
  const prompt = request.agentType ? request.prompt : `${SKILL_NOTE}\n\n${request.prompt}`
  return request.schema ? `${prompt}\n\n${schemaInstruction(request.schema)}` : prompt
}

const parseEvents = (stdout: string): OpencodeEvent[] | undefined => {
  try {
    return stdout
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line))
  } catch {
    return undefined
  }
}

const stepsOf = (turns: Turn[]) =>
  turns
    .flatMap(({ events }) => events)
    .flatMap(({ type, part }) =>
      type === 'step_finish' && part?.tokens ? [{ tokens: part.tokens, cost: part.cost }] : [],
    )

const toolCallsOf = (turns: Turn[]) => {
  const names = new Map<string, string>()
  for (const { events } of turns) {
    for (const { type, part } of events) if (type === 'tool_use' && part?.id && part.tool) names.set(part.id, part.tool)
  }
  return countToolCalls([...names.values()])
}

const usageOf = (turns: Turn[], model: string | undefined): AgentUsage => {
  const steps = stepsOf(turns)
  const tokens = steps
    .map(({ tokens: { input, output, reasoning, cache }, cost }) => ({
      inputTokens: input,
      outputTokens: output + reasoning,
      cacheReadTokens: cache.read,
      cacheWriteTokens: cache.write,
      costUsd: cost ?? null,
    }))
    .reduce(addTokens, NO_TOKENS)
  return { ...tokens, turns: steps.length, toolCalls: toolCallsOf(turns), models: model ? { [model]: tokens } : {} }
}

const lastText = (events: OpencodeEvent[]) =>
  events.filter((event) => event.type === 'text' && typeof event.part?.text === 'string').at(-1)?.part?.text

const outermostObject = (text: string) => text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)

// Open models wrap the JSON in a fence or a sentence despite the instruction. The fence goes last: it may be inside a string of the JSON.
export const extractJson = (text: string) => {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? ''
  for (const candidate of [text, outermostObject(text), fenced, outermostObject(fenced)]) {
    try {
      return { ok: true as const, value: JSON.parse(candidate) as unknown }
    } catch {}
  }
  return { ok: false as const }
}

const formatted = (turn: Turn, schema: object) => {
  if (turn.message === undefined) return { ok: false as const, problem: 'there was no final answer' }
  const parsed = extractJson(turn.message)
  if (!parsed.ok) return { ok: false as const, problem: 'the answer is not JSON' }
  const problem = schemaProblem(schema, parsed.value)
  if (problem !== undefined) return { ok: false as const, problem }
  return { ok: true as const, output: parsed.value }
}

export class OpencodeCliBackend implements Backend {
  readonly name = 'opencode-cli'
  readonly maxConcurrency: number
  readonly #settings: OpencodeCliSettings

  constructor(settings: OpencodeCliSettings = OPENCODE_CLI_DEFAULTS) {
    this.#settings = settings
    this.maxConcurrency = settings.concurrency
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    const instructions = addedInstructions(request, this.#settings)
    if (instructions === undefined) return this.#run(request, configContent(request))
    const dir = mkdtempSync(join(tmpdir(), 'perigee-agent-'))
    const instructionsFile = join(dir, 'agent.md')
    writeFileSync(instructionsFile, instructions)
    try {
      return await this.#run(request, configContent(request, instructionsFile))
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  async #run(request: AgentRequest, config: string): Promise<AgentResult> {
    const work = await this.#turn(request, config, workPrompt(request))
    if (!request.schema) {
      if (work.message === undefined) throw new BackendError('error', 'opencode run ended with no answer')
      return { output: work.message, usage: usageOf([work], request.model) }
    }
    const turns = [work]
    let turn = work
    for (let attempt = 1; ; attempt++) {
      const result = formatted(turn, request.schema)
      if (result.ok) return { output: result.output, usage: usageOf(turns, request.model) }
      if (attempt === FORMAT_ATTEMPTS || !work.sessionId) {
        throw new BackendError(
          'schema-mismatch',
          `opencode run found no output that matches the schema after ${attempt} attempts: ${result.problem}`,
        )
      }
      turn = await this.#turn(request, config, repairPrompt(result.problem, request.schema), work.sessionId)
      turns.push(turn)
    }
  }

  async #turn(request: AgentRequest, config: string, prompt: string, sessionId?: string): Promise<Turn> {
    let session = sessionId
    let text = prompt
    for (let attempt = 1; ; attempt++) {
      const exit = await this.#exec(runArgs(request, this.#settings, session), text, request, config)
      try {
        return this.#read(exit, request)
      } catch (error) {
        if (!(error instanceof RateLimited)) throw error
        if (attempt === RATE_LIMIT_ATTEMPTS) {
          throw new BackendError('error', `${error.message} (still limited after ${attempt} attempts)`, {
            failureReason: 'api-error',
          })
        }
        await sleep(error.retryAfterMs ?? Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS), request.signal)
        if (request.signal?.aborted) throw request.signal.reason
        if (error.resumable) {
          session = error.resumable
          text = CONTINUE_PROMPT
        }
      }
    }
  }

  #read(exit: Exit, request: AgentRequest): Turn {
    const events = parseEvents(exit.stdout)
    if (!events) throw this.#unclassified(exit, request, `opencode run printed output that is not JSON lines`)
    const error = events.find((event) => event.type === 'error')?.error
    if (error) {
      const status = error.status
      const message = `opencode run failed${status ? ` with HTTP ${status}` : ''}: ${error.message || error.type}`
      const detail = `${message} ${error.response?.body ?? ''}`
      if (status === 429) {
        if (USAGE_LIMIT.some((pattern) => pattern.test(detail))) throw new BackendError('usage-limit', message)
        const progressed = events.some((event) => event.type === 'step_finish')
        const session = events.find((event) => event.sessionID)?.sessionID
        throw new RateLimited(message, retryAfterMs(error.response?.headers), progressed ? session : undefined)
      }
      // An invalid key fails every agent of the run, as a missing binary does.
      if (status === 401 || error.type === 'provider.auth')
        throw new BackendError('spawn-failed', message, { failureReason: 'not-authenticated' })
      // An HTTP error is an api-error; its output stays under unclassified/ as the evidence of what the API said.
      throw this.#unclassified(exit, request, message, status ? 'api-error' : 'unclassified')
    }
    if (exit.code !== 0) {
      throw this.#unclassified(exit, request, `opencode run failed with exit code ${exit.code}: ${exit.stderr.trim()}`)
    }
    return {
      sessionId: events.find((event) => event.sessionID)?.sessionID,
      message: lastText(events),
      events,
    }
  }

  #unclassified(
    exit: Exit,
    request: AgentRequest,
    message: string,
    failureReason: AgentFailureReason = 'unclassified',
  ) {
    if (request.unclassifiedPath) {
      mkdirSync(dirname(request.unclassifiedPath), { recursive: true })
      writeFileSync(request.unclassifiedPath, exit.stdout)
    }
    return new BackendError('error', message, { failureReason })
  }

  #exec(args: string[], prompt: string, request: AgentRequest, config: string): Promise<Exit> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.#settings.binary, args, {
        cwd: request.cwd,
        env: {
          ...process.env,
          PERIGEE_RUN_PID: String(process.pid),
          // opencode 2 takes its working directory from PWD, not from the process cwd.
          PWD: request.cwd,
          OPENCODE_CONFIG_CONTENT: config,
        },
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
      child.on('close', (code) => {
        request.signal?.removeEventListener('abort', killGroup)
        if (startError) {
          reject(
            new BackendError(
              'spawn-failed',
              `the opencode binary was not found or could not start: ${startError.message}`,
              { failureReason: startFailureReason(startError) },
            ),
          )
          return
        }
        if (request.signal?.aborted) {
          reject(request.signal.reason)
          return
        }
        resolve({ stdout, stderr, code })
      })
      // A opencode that exits before it reads stdin closes the pipe: the close handler names that failure.
      child.stdin.on('error', () => {})
      // opencode run waits for stdin to end before it starts, so stdin must always be closed.
      child.stdin.end(prompt)
    })
  }
}
