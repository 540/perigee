import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readJournal } from '../journal/run-directory.ts'

export type RunFacts = { pidAlive: boolean; journalClosed: boolean; closeReason: string | null }

export const runState = ({ pidAlive, journalClosed, closeReason }: RunFacts) => {
  if (journalClosed) return String(closeReason)
  return pidAlive ? 'running' : 'orphaned'
}

export const pidAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

export const inspectRun = (runDir: string) => {
  const metadata = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'))
  const alive = pidAlive(metadata.pid)
  const events = readJournal(join(runDir, 'journal.jsonl'))
  const end = events.at(-1)?.type === 'run-end' ? events.at(-1) : undefined
  const state = runState({
    pidAlive: alive,
    journalClosed: end !== undefined,
    closeReason: end ? String(end.status) : null,
  })
  return { metadata, events, state }
}

const table = (rows: string[][]) => {
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)))
  return rows.map((row) =>
    row
      .map((cell, column) => cell.padEnd(widths[column]))
      .join('  ')
      .trimEnd(),
  )
}

export const listRuns = (stateDir: string) => {
  const runsDir = join(stateDir, 'runs')
  const runs = existsSync(runsDir)
    ? readdirSync(runsDir)
        .map((runId) => join(runsDir, runId))
        .filter((runDir) => existsSync(join(runDir, 'journal.jsonl')))
        .map(inspectRun)
        .sort((a, b) => a.metadata.startedAt.localeCompare(b.metadata.startedAt))
    : []
  const rows = runs.map(({ metadata, state }) => [
    metadata.runId,
    String(metadata.workflow),
    metadata.repo,
    state,
    metadata.startedAt,
  ])
  process.stdout.write(`${table([['RUN', 'WORKFLOW', 'REPO', 'STATE', 'STARTED'], ...rows]).join('\n')}\n`)
}
