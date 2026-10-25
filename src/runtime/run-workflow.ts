import { createContext, runInContext } from 'node:vm'
import { type Backend, BackendError } from '../backends/backend.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'

export type AgentOptions = {
  label?: string
  phase?: string
  schema?: object
  model?: string
  effort?: string
  agentType?: string
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
}

export const runWorkflow = async (workflow: LoadedWorkflow, { backend, cwd, args }: RunOptions): Promise<unknown> => {
  const agent = async (prompt: string, { phase, ...options }: AgentOptions = {}) => {
    try {
      const result = await backend.run({ prompt, cwd, ...options })
      return result.output
    } catch (error) {
      if (error instanceof BackendError) return null
      throw error
    }
  }
  const context = createContext({ agent, args })
  return runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
}
