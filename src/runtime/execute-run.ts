import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { makeRunId, RunDirectory } from '../journal/run-directory.ts'
import type { LoadedWorkflow } from '../loader/load-workflow.ts'
import { type RunOptions, runWorkflow } from './run-workflow.ts'

export type ExecuteRunOptions = Omit<RunOptions, 'runDirectory'> & { stateDir: string; runId?: string }

const gitSha = (cwd: string) => {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' })
  return git.status === 0 ? git.stdout.trim() : null
}

export const executeRun = async (
  workflow: LoadedWorkflow,
  { stateDir, runId: givenRunId, ...options }: ExecuteRunOptions,
) => {
  const startedAt = new Date()
  const runId = givenRunId ?? makeRunId(String(workflow.meta.name), startedAt)
  const runDirectory = new RunDirectory(join(stateDir, 'runs', runId))
  const metadata = {
    runId,
    workflow: workflow.meta.name,
    scriptPath: workflow.filename,
    scriptHash: createHash('sha256').update(workflow.source).digest('hex'),
    args: options.args ?? null,
    repo: options.cwd,
    gitSha: gitSha(options.cwd),
    effectiveConfig: { backend: options.backend.name },
    status: 'running',
    pid: process.pid,
    startedAt: startedAt.toISOString(),
    endedAt: null as string | null,
  }
  const finish = (status: string) =>
    runDirectory.writeJson('run.json', { ...metadata, status, endedAt: new Date().toISOString() })
  runDirectory.writeJson('run.json', metadata)
  runDirectory.writeFile('script.mjs', workflow.source)
  runDirectory.append({ type: 'run-start', runId, budget: options.budget ?? null })
  try {
    const result = await runWorkflow(workflow, { ...options, runDirectory })
    runDirectory.writeJson('result.json', result ?? null)
    runDirectory.append({ type: 'run-end', status: 'completed', result })
    finish('completed')
    return { runId, result }
  } catch (error) {
    runDirectory.append({ type: 'run-end', status: 'failed', error: String(error) })
    finish('failed')
    throw error
  }
}
