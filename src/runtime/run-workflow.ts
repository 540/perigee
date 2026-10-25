import { createHash } from 'node:crypto'
import { performance } from 'node:perf_hooks'
import { createContext, runInContext } from 'node:vm'
import { type Backend, BackendError } from '../backends/backend.ts'
import type { JournalEventInput, RunDirectory } from '../journal/run-directory.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'

export type AgentOptions = {
  model?: string
  label?: string
}

export type RunOptions = {
  backend: Backend
  cwd: string
  args?: unknown
  runDirectory?: RunDirectory
}

export const runWorkflow = async (
  workflow: LoadedWorkflow,
  { backend, cwd, args, runDirectory }: RunOptions,
): Promise<unknown> => {
  const record = (event: JournalEventInput) => runDirectory?.append(event)
  const repetitions = new Map<string, number>()
  let agentCount = 0
  const agent = async (prompt: string, options: AgentOptions = {}) => {
    agentCount += 1
    const agentId = `agent-${agentCount}`
    const hash = createHash('sha256')
      .update(JSON.stringify({ backend: backend.name, model: options.model ?? null, prompt, options }))
      .digest('hex')
    const repetition = (repetitions.get(hash) ?? 0) + 1
    repetitions.set(hash, repetition)
    const started = { agentId, label: options.label, cacheKey: `${hash}:${repetition}` }
    record({ type: 'agent-start', ...started })
    const startedAt = performance.now()
    const durationMs = () => Math.round(performance.now() - startedAt)
    try {
      const result = await backend.run({
        prompt,
        model: options.model,
        cwd,
        ...(runDirectory && { transcriptPath: runDirectory.transcriptPath(agentId) }),
      })
      record({
        type: 'agent-end',
        ...started,
        output: result.output,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
        durationMs: durationMs(),
      })
      return result.output
    } catch (error) {
      if (!(error instanceof BackendError)) throw error
      record({ type: 'agent-end', ...started, output: null, reason: error.reason, durationMs: durationMs() })
      return null
    }
  }
  const phase = (title: string) => record({ type: 'phase', title })
  const log = (message: string) => record({ type: 'log', message })
  const context = createContext({ agent, phase, log, args })
  return runInContext(`(async () => {\n${workflow.body}\n})()`, context, {
    filename: workflow.filename,
    lineOffset: -1,
  })
}
