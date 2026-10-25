import { createContext, runInContext } from 'node:vm'
import type { AgentRequest, Backend } from '../backends/backend.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'
import { Semaphore } from './semaphore.ts'

const MAX_AGENTS_PER_RUN = 1000
const MAX_ITEMS_PER_CALL = 4096

export type AgentOptions = {
  model?: string
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
  maxConcurrency?: number
}

type Stage = (prevResult: unknown, originalItem: unknown, index: number) => unknown

const checkItems = (primitive: string, count: number) => {
  if (count > MAX_ITEMS_PER_CALL)
    throw new Error(`${primitive}() accepts at most ${MAX_ITEMS_PER_CALL} items, got ${count}`)
}

const parallel = async (thunks: (() => unknown)[]) => {
  checkItems('parallel', thunks.length)
  return Promise.all(
    thunks.map((thunk) =>
      Promise.resolve()
        .then(thunk)
        .catch(() => null),
    ),
  )
}

const pipeline = async (items: unknown[], ...stages: Stage[]) => {
  checkItems('pipeline', items.length)
  return Promise.all(
    items.map(async (item, index) => {
      try {
        let result = item
        for (const stage of stages) result = await stage(result, item, index)
        return result
      } catch {
        return null
      }
    }),
  )
}

export const runWorkflow = async (
  workflow: LoadedWorkflow,
  { backend, cwd, args, maxConcurrency = 16 }: RunOptions,
): Promise<unknown> => {
  const globalSlots = new Semaphore(maxConcurrency)
  const backendSlots = new Semaphore(backend.maxConcurrency)
  const launch = (request: AgentRequest) => globalSlots.run(() => backendSlots.run(() => backend.run(request)))
  let agentCalls = 0
  const agent = async (prompt: string, options: AgentOptions = {}) => {
    agentCalls++
    if (agentCalls > MAX_AGENTS_PER_RUN) throw new Error(`a run can launch at most ${MAX_AGENTS_PER_RUN} agents`)
    const result = await launch({ prompt, model: options.model, cwd })
    return result.output
  }
  const context = createContext({ agent, parallel, pipeline, args })
  return runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
}
