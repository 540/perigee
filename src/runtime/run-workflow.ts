import { createContext, runInContext } from 'node:vm'
import type { Backend } from '../backends/backend.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'

export type AgentOptions = {
  model?: string
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
}

export const runWorkflow = async (workflow: LoadedWorkflow, { backend, cwd, args }: RunOptions): Promise<unknown> => {
  const agent = async (prompt: string, options: AgentOptions = {}) => {
    const result = await backend.run({ prompt, model: options.model, cwd })
    return result.output
  }
  const context = createContext({ agent, args })
  return runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
}
