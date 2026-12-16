import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { type Context, createContext, runInContext } from 'node:vm'
import { type AgentFailureReason, type AgentRequest, type Backend, BackendError } from '../backends/backend.ts'
import { ExecBackend } from '../exec/exec-backend.ts'
import type { JournalEventInput, RunDirectory } from '../journal/run-directory.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'
import { type Routes, workflowRouter } from '../routes/routes.ts'
import { recordProcessGroup } from './process-groups.ts'
import { type BackendRoute, routeAgent } from './route-agent.ts'
import { Semaphore } from './semaphore.ts'

const MAX_AGENTS_PER_RUN = 1000
const MAX_ITEMS_PER_CALL = 4096
const DEFAULT_AGENT_TIMEOUT_MS = 60 * 60 * 1000
// The longest delay setTimeout keeps: it fires a longer one after 1 ms.
const MAX_TIMER_MS = 2 ** 31 - 1

// Calls fire once ms have passed, in steps setTimeout keeps; an infinite ms never fires. Returns what cancels it.
const after = (ms: number, fire: () => void) => {
  const cancelled = new AbortController()
  const wait = (left: number) => {
    if (left === Number.POSITIVE_INFINITY || cancelled.signal.aborted) return
    const step = Math.min(left, MAX_TIMER_MS)
    const timer = setTimeout(() => (left > MAX_TIMER_MS ? wait(left - step) : fire()), step).unref()
    cancelled.signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  }
  wait(ms)
  return () => cancelled.abort()
}

export type AgentOptions = {
  label?: string
  phase?: string
  schema?: object
  model?: string
  effort?: string
  agentType?: string
  isolation?: string
}

// Why a run failed: the reason of the agent that failed it, or a reason of the run itself.
export type RunFailureReason =
  | AgentFailureReason
  | 'workflow-error'
  | 'budget-exhausted'
  | 'agent-limit'
  | 'workflow-not-found'
  | 'invalid-workflow'
  | 'invalid-config'

export type AgentFailure = {
  agentId: string
  label?: string
  phase?: string
  reason: AgentFailureReason
  retryAt?: string
}

export type RunFailure = { reason: RunFailureReason } & Partial<Omit<AgentFailure, 'reason'>>

// What the end of a run says about failures: the failed agents, and why a failed run failed.
export type RunEndSummary = { failure?: RunFailure; agentFailures: AgentFailure[] }

// An error of perigee that names its reason. Its name stays Error, so its text is that of a plain Error.
export class RunError extends Error {
  readonly reason: RunFailureReason

  constructor(reason: RunFailureReason, message: string) {
    super(message)
    this.reason = reason
  }
}

export type ResumeState = {
  cache: ReadonlyMap<string, unknown>
  agentIdOffset: number
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
  maxConcurrency?: number
  maxAgents?: number
  agentTimeoutMs?: number
  defaultModel?: string
  backends?: Record<string, BackendRoute>
  routes?: Routes
  runDirectory?: RunDirectory
  resume?: ResumeState
  budget?: number | null
  signal?: AbortSignal
  warn?: (message: string) => void
  onEnd?: (summary: RunEndSummary) => void
}

const unsupported = (feature: string) => new Error(`${feature} is not supported in this version of perigee`)

const nestedWorkflow = () => {
  throw unsupported('workflow()')
}

const nondeterministic = (call: string) => () => {
  throw new Error(`${call} is not allowed in a workflow: it breaks deterministic resume`)
}

const sandboxClock = (context: Context) => {
  const sandbox = runInContext('({ Date, Math })', context)
  sandbox.Date.now = nondeterministic('Date.now()')
  sandbox.Math.random = nondeterministic('Math.random()')
  context.Date = new Proxy(sandbox.Date, {
    apply: nondeterministic('Date() without new'),
    construct: (target, argArray, newTarget) => {
      if (argArray.length === 0) nondeterministic('new Date() without arguments')()
      return Reflect.construct(target, argArray, newTarget)
    },
  })
}

type Stage = (prevResult: unknown, originalItem: unknown, index: number) => unknown

const checkItems = (primitive: string, count: number) => {
  if (count > MAX_ITEMS_PER_CALL)
    throw new Error(`${primitive}() accepts at most ${MAX_ITEMS_PER_CALL} items, got ${count}`)
}

const failureMessage = (error: unknown) => {
  if (typeof error === 'string') return error
  const message = (error as { message?: unknown } | null | undefined)?.message
  return typeof message === 'string' ? message : '<non-string error>'
}

const settle = async (primitive: string, tasks: Promise<unknown>[], log: (message: string) => void) =>
  (await Promise.allSettled(tasks)).map((outcome, index) => {
    if (outcome.status === 'fulfilled') return outcome.value
    log(`${primitive}[${index}] failed: ${failureMessage(outcome.reason)}`)
    return null
  })

const concurrency = (log: (message: string) => void) => ({
  parallel: async (thunks: (() => unknown)[]) => {
    checkItems('parallel', thunks.length)
    return settle(
      'parallel',
      thunks.map((thunk) => Promise.resolve().then(thunk)),
      log,
    )
  },
  pipeline: async (items: unknown[], ...stages: Stage[]) => {
    checkItems('pipeline', items.length)
    return settle(
      'pipeline',
      items.map(async (item, index) => {
        let result = item
        for (const stage of stages) result = await stage(result, item, index)
        return result
      }),
      log,
    )
  },
})

export const runWorkflow = async (
  workflow: LoadedWorkflow,
  {
    backend,
    cwd,
    args,
    maxConcurrency = 16,
    maxAgents = MAX_AGENTS_PER_RUN,
    agentTimeoutMs = DEFAULT_AGENT_TIMEOUT_MS,
    defaultModel,
    backends = {},
    routes,
    runDirectory,
    resume = { cache: new Map(), agentIdOffset: 0 },
    budget: total = null,
    signal = new AbortController().signal,
    warn = () => {},
    onEnd = () => {},
  }: RunOptions,
): Promise<unknown> => {
  const globalSlots = new Semaphore(maxConcurrency)
  const backendSlots = new Map<Backend, Semaphore>()
  const slotsOf = (target: Backend) => {
    const slots = backendSlots.get(target) ?? new Semaphore(target.maxConcurrency)
    backendSlots.set(target, slots)
    return slots
  }
  let fatalError: BackendError | undefined
  let fatalFailure: AgentFailure | undefined
  const agentFailures: AgentFailure[] = []
  let usageLimitReached = false
  const cancellation = new AbortController()
  signal.addEventListener('abort', () => cancellation.abort(new BackendError('cancelled', 'the run was stopped')))
  const runWithTimeout = async (target: Backend, request: AgentRequest) => {
    if (usageLimitReached)
      throw new BackendError('usage-limit', 'not launched: the subscription usage limit was reached')
    cancellation.signal.throwIfAborted()
    const controller = new AbortController()
    const cancelTimer = after(agentTimeoutMs, () =>
      controller.abort(new BackendError('timeout', `the agent did not finish within ${agentTimeoutMs} ms`)),
    )
    const agentSignal = AbortSignal.any([controller.signal, cancellation.signal])
    const interrupted = new Promise<never>((_, reject) =>
      agentSignal.addEventListener('abort', () => reject(agentSignal.reason)),
    )
    return Promise.race([target.run({ ...request, signal: agentSignal }), interrupted]).finally(cancelTimer)
  }
  const launch = (target: Backend, request: AgentRequest) => {
    const run = () => globalSlots.run(() => runWithTimeout(target, request))
    return Number.isFinite(target.maxConcurrency) ? slotsOf(target).run(run) : run()
  }
  const record = (event: JournalEventInput) => runDirectory?.append(event)
  const router = workflowRouter(routes, String(workflow.meta.name))
  const repetitions = new Map<string, number>()
  let agentCalls = 0
  let spent = 0
  const budget = {
    total,
    spent: () => spent,
    remaining: () => (total === null ? Number.POSITIVE_INFINITY : Math.max(0, total - spent)),
  }
  const call = async (prompt: string, options: AgentOptions = {}) => {
    const { phase: agentPhase, isolation, ...request } = options
    if (isolation !== undefined) throw unsupported(`isolation: '${isolation}'`)
    if (fatalError) throw fatalError
    const route = routeAgent(router.route(options), options.model, { backend, defaultModel }, backends)
    const { model } = route
    const hash = createHash('sha256')
      .update(JSON.stringify({ backend: route.backend.name, model: model ?? null, prompt, options }))
      .digest('hex')
    const repetition = (repetitions.get(hash) ?? 0) + 1
    repetitions.set(hash, repetition)
    const cacheKey = `${hash}:${repetition}`
    const cached = resume.cache.has(cacheKey)
    if (!cached && !(route.backend instanceof ExecBackend) && budget.remaining() === 0)
      throw new RunError('budget-exhausted', `budget exhausted: spent ${spent} of ${total} output tokens`)
    agentCalls++
    if (agentCalls > maxAgents) throw new RunError('agent-limit', `a run can launch at most ${maxAgents} agents`)
    const agentId = `agent-${resume.agentIdOffset + agentCalls}`
    const started = { agentId, label: options.label, phase: agentPhase, backend: route.backend.name, cacheKey }
    record({ type: 'agent-start', ...started })
    if (cached) {
      const output = resume.cache.get(cacheKey)
      record({ type: 'agent-end', ...started, output, cached: true })
      return output
    }
    const startedAt = performance.now()
    const durationMs = () => Math.round(performance.now() - startedAt)
    try {
      const result = await launch(route.backend, {
        prompt,
        cwd,
        ...request,
        ...(model && { model }),
        ...(runDirectory && {
          onProcessGroup: (pgid) => recordProcessGroup(runDirectory.path, pgid),
          onCommand: (state, commandId) => record({ type: `command-${state}`, agentId, commandId }),
          transcriptPath: runDirectory.transcriptPath(agentId),
          unclassifiedPath: runDirectory.unclassifiedPath(options.label ?? agentId),
        }),
      })
      spent += result.usage.outputTokens
      record({
        type: 'agent-end',
        ...started,
        output: result.output,
        ...result.usage,
        ...(result.effectivePermissionMode && { effectivePermissionMode: result.effectivePermissionMode }),
        durationMs: durationMs(),
      })
      return result.output
    } catch (error) {
      if (!(error instanceof BackendError)) throw error
      record({
        type: 'agent-end',
        ...started,
        output: null,
        reason: error.reason,
        error: error.message,
        ...error.details,
        durationMs: durationMs(),
      })
      const { failureReason, retryAt } = error.details
      const failure = { agentId, label: options.label, phase: agentPhase, reason: failureReason, retryAt }
      agentFailures.push(failure)
      if (error.reason === 'usage-limit') usageLimitReached = true
      if (error.reason === 'spawn-failed') {
        // The first fatal agent failed the run; the ones in parallel with it only failed after it.
        fatalError ??= error
        fatalFailure ??= failure
        throw error
      }
      return null
    }
  }
  // The calls not settled yet, so that the run ends after the agent-end of every agent it started.
  const running = new Set<Promise<unknown>>()
  const agent = (prompt: string, options?: AgentOptions) => {
    const pending = call(prompt, options)
    running.add(pending)
    pending.then(
      () => running.delete(pending),
      () => running.delete(pending),
    )
    return pending
  }
  const phase = (title: string) => record({ type: 'phase', title })
  const log = (message: string) => record({ type: 'log', message })
  const context = createContext({ agent, ...concurrency(log), phase, log, args, budget, workflow: nestedWorkflow })
  sandboxClock(context)
  const script = runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
  // The agent that failed the run, else the usage limit, which nulls the agents the script then fails on, else the
  // reason the error names.
  const failureOf = (error: unknown): RunFailure => {
    if (fatalFailure) return fatalFailure
    const limited = agentFailures.filter((failure) => failure.reason === 'usage-limit')
    // ISO dates in UTC sort as text. The limit lifts at the latest reset of the agents that hit it.
    const retryAt = limited
      .map((failure) => failure.retryAt)
      .filter((at) => at !== undefined)
      .sort()
      .at(-1)
    if (limited.length > 0) return { ...limited[0], retryAt }
    return { reason: error instanceof RunError ? error.reason : 'workflow-error' }
  }
  // The agents still running when the script ends are stopped by perigee: their agent-end says cancelled, and they
  // are not failures of the run. The list goes out as a copy, so an agent-end that comes later does not change it.
  const ended = (failure?: RunFailure) =>
    onEnd({
      ...(failure && { failure }),
      agentFailures: agentFailures.filter((agentFailure) => agentFailure.reason !== 'cancelled'),
    })
  try {
    const result = await script.finally(async () => {
      cancellation.abort(new BackendError('cancelled', 'the script ended before the agent finished'))
      // An agent that settles can start another one, from a then of the script, so wait until none is left.
      while (running.size > 0) await Promise.allSettled(running)
      for (const rule of router.unmatched()) {
        record({ type: 'unmatched-route', ...rule })
        warn(`route ${rule.section}[${rule.index}] ${JSON.stringify(rule.match)} matched no agent`)
      }
      if (fatalError) throw fatalError
    })
    if (usageLimitReached)
      throw new RunError('usage-limit', 'the subscription usage limit was reached: resume the run once it resets')
    ended()
    return result
  } catch (error) {
    ended(failureOf(error))
    throw error
  }
}
