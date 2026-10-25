import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))

export const deadPid = () => Number(spawnSync(process.execPath, ['-e', '']).pid)

type PreparedRun = {
  runId: string
  pid: number
  events: Record<string, unknown>[]
  workflow?: string
  repo?: string
  startedAt?: string
}

export const prepareRun = (
  stateDir: string,
  { runId, pid, events, workflow = 'wf', repo = '/repo', startedAt = '2026-10-25T10:00:00.000Z' }: PreparedRun,
) => {
  const runDir = join(stateDir, 'runs', runId)
  mkdirSync(runDir, { recursive: true })
  writeFileSync(join(runDir, 'run.json'), JSON.stringify({ runId, workflow, repo, pid, startedAt }))
  const lines = events.map((event, index) => JSON.stringify({ seq: index + 1, at: startedAt, ...event }))
  writeFileSync(join(runDir, 'journal.jsonl'), `${lines.join('\n')}\n`)
  return runDir
}
