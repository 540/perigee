import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type JournalEvent, type JournalEventInput, makeRunId, RunDirectory } from '../journal/run-directory.ts'
import { type LoadedWorkflow, loadWorkflow } from '../loader/load-workflow.ts'
import { cleanupRunProcessGroups, processStart } from './process-groups.ts'
import { type RunEndSummary, type RunOptions, runWorkflow } from './run-workflow.ts'

export type ExecuteRunOptions = Omit<RunOptions, 'runDirectory' | 'resume'> & {
  stateDir: string
  runId?: string
  effectiveConfig?: object
}

export type ResumeRunOptions = Omit<ExecuteRunOptions, 'cwd' | 'args' | 'budget' | 'runId'> & {
  scriptPath?: string
  warn: (message: string) => void
}

type RunMetadata = Record<string, unknown> & { runId: string }

const scriptHash = (workflow: LoadedWorkflow) => createHash('sha256').update(workflow.source).digest('hex')

const gitSha = (cwd: string) => {
  const git = spawnSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' })
  return git.status === 0 ? git.stdout.trim() : null
}

const readMetadata = (runDir: string): RunMetadata => JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'))

const headMoved = (previous: RunMetadata) => {
  const sha = gitSha(String(previous.repo))
  return sha === previous.gitSha ? [] : [`repo HEAD changed since the run started: ${previous.gitSha} -> ${sha}`]
}

export const runRepo = (stateDir: string, runId: string) => String(readMetadata(join(stateDir, 'runs', runId)).repo)

export const headMovedWarning = (stateDir: string, runId: string) =>
  headMoved(readMetadata(join(stateDir, 'runs', runId)))

export const executeRun = async (
  workflow: LoadedWorkflow,
  { stateDir, runId: givenRunId, effectiveConfig, ...options }: ExecuteRunOptions,
) => {
  const startedAt = new Date()
  const runId = givenRunId ?? makeRunId(String(workflow.meta.name), startedAt)
  const runDirectory = new RunDirectory(join(stateDir, 'runs', runId))
  const metadata = {
    runId,
    workflow: workflow.meta.name,
    scriptPath: workflow.filename,
    scriptHash: scriptHash(workflow),
    args: options.args ?? null,
    repo: options.cwd,
    gitSha: gitSha(options.cwd),
    effectiveConfig: effectiveConfig ?? { backend: options.backend.name },
    status: 'running',
    pid: process.pid,
    pidStartedAt: await processStart(process.pid),
    startedAt: startedAt.toISOString(),
    endedAt: null as string | null,
  }
  return drive(runDirectory, metadata, workflow, { type: 'run-start', runId, budget: options.budget ?? null }, options)
}

const drive = async (
  runDirectory: RunDirectory,
  metadata: RunMetadata,
  workflow: LoadedWorkflow,
  startEvent: JournalEventInput,
  options: RunOptions,
) => {
  const { runId } = metadata
  let summary: RunEndSummary = { agentFailures: [] }
  // A stopped run says so in its status: its failures are the agents it stopped.
  const failures = (status: string) =>
    status === 'stopped'
      ? {}
      : {
          ...(status === 'failed' && { failure: summary.failure ?? { reason: 'workflow-error' } }),
          ...(summary.agentFailures.length > 0 && { agentFailures: summary.agentFailures }),
        }
  const finish = (status: string) =>
    runDirectory.writeJson('run.json', { ...metadata, status, endedAt: new Date().toISOString(), ...failures(status) })
  runDirectory.writeJson('run.json', metadata)
  runDirectory.writeFile('script.mjs', workflow.source)
  runDirectory.append(startEvent)
  const onEnd = (ended: RunEndSummary) => {
    summary = ended
  }
  try {
    const result = await runWorkflow(workflow, { ...options, runDirectory, onEnd })
    await cleanupRunProcessGroups(runDirectory.path)
    const status = options.signal?.aborted ? 'stopped' : 'completed'
    runDirectory.writeJson('result.json', result ?? null)
    runDirectory.append({ type: 'run-end', status, result, ...failures(status) })
    finish(status)
    return { runId, result }
  } catch (error) {
    await cleanupRunProcessGroups(runDirectory.path)
    const status = options.signal?.aborted ? 'stopped' : 'failed'
    runDirectory.append({ type: 'run-end', status, error: String(error), ...failures(status) })
    finish(status)
    throw error
  }
}

const cachedOutputs = (events: JournalEvent[]) =>
  new Map(
    events
      .filter((event) => event.type === 'agent-end' && event.output !== null)
      .map((event) => [String(event.cacheKey), event.output]),
  )

export const resumeRun = async (
  runId: string,
  { stateDir, scriptPath, warn, effectiveConfig, ...options }: ResumeRunOptions,
) => {
  const { runDirectory, events } = RunDirectory.reopen(join(stateDir, 'runs', runId))
  const previous = readMetadata(runDirectory.path)
  const repo = String(previous.repo)
  const workflow = await loadWorkflow(scriptPath ?? join(runDirectory.path, 'script.mjs'))
  headMoved(previous).forEach(warn)
  const budget = events[0].budget as number | null
  const metadata = {
    ...previous,
    ...(scriptPath && { scriptPath: workflow.filename }),
    scriptHash: scriptHash(workflow),
    effectiveConfig: effectiveConfig ?? previous.effectiveConfig,
    status: 'running',
    pid: process.pid,
    pidStartedAt: await processStart(process.pid),
    endedAt: null,
    // The failures of the previous attempt are not those of this one.
    failure: undefined,
    agentFailures: undefined,
  }
  return drive(
    runDirectory,
    metadata,
    workflow,
    { type: 'run-resume', runId, scriptPath: workflow.filename, budget },
    {
      ...options,
      warn,
      cwd: repo,
      args: previous.args ?? undefined,
      budget,
      resume: {
        cache: cachedOutputs(events),
        agentIdOffset: events.filter((event) => event.type === 'agent-start').length,
      },
    },
  )
}
