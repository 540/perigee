import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { type Context, createContext, runInContext } from 'node:vm'
import { type AgentRequest, type Backend, BackendError } from '../backends/backend.ts'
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

export type AgentOptions = {
  label?: string
  phase?: string
  schema?: object
  model?: string
  effort?: string
  agentType?: string
  isolation?: string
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
}

const unsupported = (feature: string) => new Error(`${feature} is not supported in this version of perigeo`)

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
  let usageLimitReached = false
  const cancellation = new AbortController()
  signal.addEventListener('abort', () => cancellation.abort(new BackendError('cancelled', 'the run was stopped')))
  const runWithTimeout = async (target: Backend, request: AgentRequest) => {
    if (usageLimitReached)
      throw new BackendError('usage-limit', 'not launched: the subscription usage limit was reached')
    cancellation.signal.throwIfAborted()
    const controller = new AbortController()
    const timer = setTimeout(
      () => controller.abort(new BackendError('timeout', `the agent did not finish within ${agentTimeoutMs} ms`)),
      agentTimeoutMs,
    ).unref()
    const agentSignal = AbortSignal.any([controller.signal, cancellation.signal])
    const interrupted = new Promise<never>((_, reject) =>
      agentSignal.addEventListener('abort', () => reject(agentSignal.reason)),
    )
    return Promise.race([target.run({ ...request, signal: agentSignal }), interrupted]).finally(() =>
      clearTimeout(timer),
    )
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
  const agent = async (prompt: string, options: AgentOptions = {}) => {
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
      throw new Error(`budget exhausted: spent ${spent} of ${total} output tokens`)
    agentCalls++
    if (agentCalls > maxAgents) throw new Error(`a run can launch at most ${maxAgents} agents`)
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
      if (error.reason === 'usage-limit') usageLimitReached = true
      if (error.reason === 'spawn-failed') {
        fatalError = error
        throw error
      }
      return null
    }
  }
  const phase = (title: string) => record({ type: 'phase', title })
  const log = (message: string) => record({ type: 'log', message })
  const context = createContext({ agent, ...concurrency(log), phase, log, args, budget, workflow: nestedWorkflow })
  sandboxClock(context)
  const script = runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
  const result = await script.finally(() => {
    for (const rule of router.unmatched()) {
      record({ type: 'unmatched-route', ...rule })
      warn(`route ${rule.section}[${rule.index}] ${JSON.stringify(rule.match)} matched no agent`)
    }
    if (fatalError) throw fatalError
  })
  if (usageLimitReached) throw new Error('the subscription usage limit was reached: resume the run once it resets')
  return result
}
