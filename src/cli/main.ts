#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { SETTING_SOURCES } from '../backends/claude-cli/claude-cli-backend.ts'
import { BACKEND_NAMES, configuredRunOptions, loadConfig, PERMISSION_MODES } from '../config/config.ts'
import { makeRunId, readJournal } from '../journal/run-directory.ts'
import { loadWorkflow } from '../loader/load-workflow.ts'
import { resolveWorkflow } from '../loader/resolve-workflow.ts'
import { loadRoutes } from '../routes/routes.ts'
import { executeRun, headMovedWarning, resumeRun, runRepo } from '../runtime/execute-run.ts'
import { cleanupRunProcessGroups, stopProcess } from '../runtime/process-groups.ts'
import type { RunFailureReason } from '../runtime/run-workflow.ts'
import { listWorkflows } from './list.ts'
import { inspectRun, listRuns, pidAlive } from './runs.ts'
import { watchRun } from './watch.ts'

const USAGE =
  'usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list\nCONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]'

type ConfigFlagValues = {
  concurrency?: string
  'agent-timeout'?: string
  model?: string
  'permission-mode'?: string
  'disallowed-tools'?: string[]
  'setting-sources'?: string
  language?: string
  'dangerously-skip-permissions'?: boolean
  routes?: string
}

type RunFlags = ConfigFlagValues & { foreground?: boolean; args?: string; budget?: string; 'run-id'?: string }

type ResumeFlags = ConfigFlagValues & { foreground?: boolean; script?: string }

const version = () =>
  (
    JSON.parse(readFileSync(fileURLToPath(new URL('../../package.json', import.meta.url)), 'utf8')) as {
      version: string
    }
  ).version

// A failure before the run starts, with no journal to say why: main prints its reason after its error.
class StartFailure {
  readonly reason: RunFailureReason
  readonly error: unknown

  constructor(reason: RunFailureReason, error: unknown) {
    this.reason = reason
    this.error = error
  }
}

const beforeStart = async <T>(reason: RunFailureReason, step: () => T | Promise<T>) => {
  try {
    return await step()
  } catch (error) {
    throw new StartFailure(reason, error)
  }
}

const stateDir = () => process.env.PERIGEE_HOME ?? join(homedir(), '.perigee')

const runDirOf = (runId: string) => join(stateDir(), 'runs', runId)

const formatResult = (result: unknown) => (typeof result === 'string' ? result : JSON.stringify(result))

const printResult = (result: unknown) => {
  if (result !== undefined) process.stdout.write(`${formatResult(result)}\n`)
}

const watch = async (runId: string) => {
  const state = await watchRun(runDirOf(runId), {
    tty: process.stdout.isTTY,
    write: (text) => process.stdout.write(text),
  })
  if (state !== 'completed') process.exitCode = 1
}

const stop = async (runId: string) => {
  const runDir = runDirOf(runId)
  const { metadata, state } = inspectRun(runDir)
  if (state !== 'running') {
    await cleanupRunProcessGroups(runDir)
    process.stdout.write(`run ${runId} is already ${state}\n`)
    return
  }
  const startedAt = typeof metadata.pidStartedAt === 'string' ? metadata.pidStartedAt : null
  await stopProcess(metadata.pid, { startedAt })
  await cleanupRunProcessGroups(runDir)
  process.stdout.write(`run ${runId} ${inspectRun(runDir).state}\n`)
}

const stopSignal = () => {
  const controller = new AbortController()
  const onSignal = () => controller.abort()
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.once(signal, onSignal)
  return controller.signal
}

const starts = (runId: string) => {
  const journal = join(runDirOf(runId), 'journal.jsonl')
  if (!existsSync(journal)) return 0
  return readJournal(journal).filter((event) => event.type === 'run-start' || event.type === 'run-resume').length
}

const waitForStart = async (runId: string, pid: number, before: number) => {
  while (starts(runId) === before) {
    if (!pidAlive(pid)) throw new Error(`run ${runId} exited before starting`)
    await setTimeout(20)
  }
}

const forwardedFlags = (values: RunFlags) => [
  ...(
    [
      'args',
      'budget',
      'concurrency',
      'agent-timeout',
      'model',
      'permission-mode',
      'setting-sources',
      'language',
    ] as const
  ).flatMap((flag) => (values[flag] === undefined ? [] : [`--${flag}`, values[flag]])),
  ...(values['disallowed-tools'] ?? []).flatMap((rule) => ['--disallowed-tools', rule]),
  ...(values['dangerously-skip-permissions'] ? ['--dangerously-skip-permissions'] : []),
  ...(values.routes === undefined ? [] : ['--routes', resolve(values.routes)]),
]

const detach = async (runId: string, args: string[]) => {
  const before = starts(runId)
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args, '--foreground'], {
    detached: true,
    stdio: 'ignore',
  })
  child.unref()
  process.stdout.write(`${runId}\n`)
  await waitForStart(runId, Number(child.pid), before)
  await watch(runId)
}

const parseBudget = (value: string) => {
  const match = /^(\d+)(k?)$/.exec(value)
  if (!match) throw new Error(`--budget expects a number of output tokens, optionally with a k suffix: ${value}`)
  return Number(match[1]) * (match[2] ? 1000 : 1)
}

const parsePositive = (flag: string, value: string | undefined, valid: (n: number) => boolean) => {
  if (value === undefined) return undefined
  if (!valid(Number(value))) throw new Error(`--${flag} expects a positive number: ${value}`)
  return Number(value)
}

const parsePermissionMode = (value: string | undefined) => {
  if (value !== undefined && !PERMISSION_MODES.includes(value))
    throw new Error(`--permission-mode expects one of ${PERMISSION_MODES.join(', ')}: ${value}`)
  return value
}

const parseSettingSources = (value: string | undefined) => {
  if (value === undefined) return undefined
  const sources = value.split(',')
  if (sources.some((source) => !SETTING_SOURCES.includes(source)))
    throw new Error(`--setting-sources expects a comma-separated list of ${SETTING_SOURCES.join(', ')}: ${value}`)
  return sources
}

const config = (values: ConfigFlagValues) =>
  loadConfig(stateDir(), {
    concurrency: parsePositive('concurrency', values.concurrency, (n) => Number.isInteger(n) && n > 0),
    agentTimeoutMinutes: parsePositive('agent-timeout', values['agent-timeout'], (n) => Number.isFinite(n) && n > 0),
    model: values.model,
    skipPermissions: values['dangerously-skip-permissions'],
    permissionMode: parsePermissionMode(values['permission-mode']),
    disallowedTools: values['disallowed-tools'],
    settingSources: parseSettingSources(values['setting-sources']),
    language: values.language,
  })

const routes = (values: ConfigFlagValues, repo: string) =>
  loadRoutes({ flag: values.routes, cwd: repo, home: stateDir() }, BACKEND_NAMES)

const run = async (file: string, repo: string, values: RunFlags) => {
  const effectiveConfig = await beforeStart('invalid-config', () => config(values))
  const runRoutes = await beforeStart('invalid-config', () => routes(values, repo))
  const budget = await beforeStart('invalid-config', () =>
    values.budget === undefined ? null : parseBudget(values.budget),
  )
  const path = await beforeStart('workflow-not-found', () => resolveWorkflow(file, repo).path)
  const workflow = await beforeStart('invalid-workflow', () => loadWorkflow(path))
  if (!values.foreground) {
    const runId = makeRunId(String(workflow.meta.name), new Date())
    return detach(runId, ['run', workflow.filename, '--run-id', runId, '--cwd', repo, ...forwardedFlags(values)])
  }
  const { result } = await executeRun(workflow, {
    ...configuredRunOptions(effectiveConfig, runRoutes),
    cwd: repo,
    args: values.args === undefined ? undefined : JSON.parse(values.args),
    budget,
    stateDir: stateDir(),
    runId: values['run-id'],
    warn,
    signal: stopSignal(),
  })
  printResult(result)
}

const warn = (message: string) => process.stderr.write(`perigee: warning: ${message}\n`)

const resume = async (runId: string, values: ResumeFlags) => {
  const effectiveConfig = await beforeStart('invalid-config', () => config(values))
  const repo = runRepo(stateDir(), runId)
  const runRoutes = await beforeStart('invalid-config', () => routes(values, repo))
  if (!values.foreground) {
    headMovedWarning(stateDir(), runId).forEach(warn)
    return detach(runId, [
      'resume',
      runId,
      ...(values.script === undefined ? [] : ['--script', values.script]),
      ...forwardedFlags(values),
    ])
  }
  const { result } = await resumeRun(runId, {
    ...configuredRunOptions(effectiveConfig, runRoutes),
    stateDir: stateDir(),
    scriptPath: values.script,
    warn,
    signal: stopSignal(),
  })
  printResult(result)
}

const main = async (argv: string[]) => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      version: { type: 'boolean' },
      foreground: { type: 'boolean' },
      args: { type: 'string' },
      cwd: { type: 'string' },
      script: { type: 'string' },
      budget: { type: 'string' },
      'run-id': { type: 'string' },
      concurrency: { type: 'string' },
      'agent-timeout': { type: 'string' },
      model: { type: 'string' },
      'permission-mode': { type: 'string' },
      'disallowed-tools': { type: 'string', multiple: true },
      'setting-sources': { type: 'string' },
      language: { type: 'string' },
      'dangerously-skip-permissions': { type: 'boolean' },
      routes: { type: 'string' },
    },
  })
  if (values.version) {
    process.stdout.write(`perigee ${version()}\n`)
    return
  }
  const [command, target] = positionals
  const repo = resolve(values.cwd ?? process.cwd())
  if (command === 'list') return listWorkflows(repo)
  if (command === 'runs') return listRuns(stateDir())
  if (command === 'resume' && target) return resume(target, values)
  if (command === 'watch' && target) return watch(target)
  if (command === 'stop' && target) return stop(target)
  if (command === 'run' && target) return run(target, repo, values)
  throw new Error(USAGE)
}

main(process.argv.slice(2)).catch((error: unknown) => {
  const failure = error instanceof StartFailure ? error : undefined
  process.stderr.write(`perigee: ${String(failure ? failure.error : error)}\n`)
  if (failure) process.stderr.write(`perigee: failure: ${failure.reason}\n`)
  process.exitCode = 1
})
