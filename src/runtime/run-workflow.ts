import { type Context, createContext, runInContext } from 'node:vm'
import type { Backend } from '../backends/backend.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'

export type AgentOptions = {
  model?: string
  isolation?: string
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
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
    construct: (target, argArray, newTarget) => {
      if (argArray.length === 0) nondeterministic('new Date() without arguments')()
      return Reflect.construct(target, argArray, newTarget)
    },
  })
}

export const runWorkflow = async (workflow: LoadedWorkflow, { backend, cwd, args }: RunOptions): Promise<unknown> => {
  const agent = async (prompt: string, options: AgentOptions = {}) => {
    if (options.isolation !== undefined) throw unsupported(`isolation: '${options.isolation}'`)
    const result = await backend.run({ prompt, model: options.model, cwd })
    return result.output
  }
  const context = createContext({ agent, args, workflow: nestedWorkflow })
  sandboxClock(context)
  return runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
}
