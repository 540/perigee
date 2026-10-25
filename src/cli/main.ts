#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { ClaudeCliBackend } from '../backends/claude-cli/claude-cli-backend.ts'
import { makeRunId, readJournal } from '../journal/run-directory.ts'
import { loadWorkflow } from '../loader/load-workflow.ts'
import { resolveWorkflow } from '../loader/resolve-workflow.ts'
import { executeRun, headMovedWarning, resumeRun } from '../runtime/execute-run.ts'
import { listWorkflows } from './list.ts'
import { inspectRun, listRuns, pidAlive } from './runs.ts'
import { watchRun } from './watch.ts'

const USAGE =
  'usage: perigeo run <file> [--foreground] [--args JSON] [--budget TOKENS] | resume <runId> [--foreground] [--script PATH] | watch <runId> | stop <runId> | runs | list'

type RunFlags = { foreground?: boolean; args?: string; budget?: string; 'run-id'?: string }

const stateDir = () => process.env.PERIGEO_HOME ?? join(homedir(), '.perigeo')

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
  const { metadata, state } = inspectRun(runDirOf(runId))
  if (state !== 'running') {
    process.stdout.write(`run ${runId} is already ${state}\n`)
    return
  }
  process.kill(metadata.pid, 'SIGTERM')
  while (inspectRun(runDirOf(runId)).state === 'running') await setTimeout(20)
  process.stdout.write(`run ${runId} ${inspectRun(runDirOf(runId)).state}\n`)
}

const stopSignal = () => {
  const controller = new AbortController()
  process.once('SIGTERM', () => controller.abort())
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

const forwardedFlags = (values: RunFlags) =>
  (['args', 'budget'] as const).flatMap((flag) => (values[flag] === undefined ? [] : [`--${flag}`, values[flag]]))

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

const run = async (file: string, repo: string, values: RunFlags) => {
  const budget = values.budget === undefined ? null : parseBudget(values.budget)
  const workflow = await loadWorkflow(resolveWorkflow(file, repo).path)
  if (!values.foreground) {
    const runId = makeRunId(String(workflow.meta.name), new Date())
    return detach(runId, ['run', workflow.filename, '--run-id', runId, '--cwd', repo, ...forwardedFlags(values)])
  }
  const { result } = await executeRun(workflow, {
    backend: new ClaudeCliBackend(),
    cwd: repo,
    args: values.args === undefined ? undefined : JSON.parse(values.args),
    budget,
    stateDir: stateDir(),
    runId: values['run-id'],
    signal: stopSignal(),
  })
  printResult(result)
}

const warn = (message: string) => process.stderr.write(`perigeo: warning: ${message}\n`)

const resume = async (runId: string, values: { foreground?: boolean; script?: string }) => {
  if (!values.foreground) {
    headMovedWarning(stateDir(), runId).forEach(warn)
    return detach(runId, ['resume', runId, ...(values.script === undefined ? [] : ['--script', values.script])])
  }
  const { result } = await resumeRun(runId, {
    backend: new ClaudeCliBackend(),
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
      foreground: { type: 'boolean' },
      args: { type: 'string' },
      cwd: { type: 'string' },
      script: { type: 'string' },
      budget: { type: 'string' },
      'run-id': { type: 'string' },
    },
  })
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
  process.stderr.write(`perigeo: ${String(error)}\n`)
  process.exitCode = 1
})
