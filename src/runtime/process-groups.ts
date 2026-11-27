import { type ChildProcess, execFile } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export type RecordedProcessGroup = {
  pgid: number
  startedAt: string | null
}

export type CleanupOptions = {
  graceMs?: number
  pollMs?: number
  killWaitMs?: number
}

const DEFAULT_GRACE_MS = 5_000
const DEFAULT_POLL_MS = 100
const DEFAULT_KILL_WAIT_MS = 1_000
// Exceeds the internal run cleanup budget (5 s SIGTERM + 1 s SIGKILL) so perigeo stop lets the run finish cleanly.
const DEFAULT_STOP_RUN_GRACE_MS = 12_000
const GROUPS_FILE = 'process-groups.jsonl'

const errorCode = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : undefined

export const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return errorCode(error) === 'EPERM'
  }
}

export const groupAlive = (pgid: number): boolean => {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (error) {
    return errorCode(error) === 'EPERM'
  }
}

export const processStart = (pid: number): Promise<string | null> =>
  new Promise((resolve) => {
    execFile(
      'ps',
      ['-o', 'lstart=', '-p', String(pid)],
      { env: { ...process.env, LC_ALL: 'C' }, timeout: 2_000 },
      (error, stdout) => {
        const started = stdout.trim()
        resolve(error === null && started !== '' ? started : null)
      },
    )
  })

export const recordProcessGroup = (runDir: string, pgid: number): void => {
  const file = join(runDir, GROUPS_FILE)
  appendFileSync(file, `${JSON.stringify({ pgid, startedAt: null })}\n`)
  void processStart(pgid).then((startedAt) => {
    if (startedAt === null || !existsSync(runDir)) return
    try {
      appendFileSync(file, `${JSON.stringify({ pgid, startedAt })}\n`)
    } catch {
      // Run directory was removed while reading process start time.
    }
  })
}

export const readProcessGroups = (runDir: string): RecordedProcessGroup[] => {
  const file = join(runDir, GROUPS_FILE)
  if (!existsSync(file)) return []
  const byPgid = new Map<number, RecordedProcessGroup>()
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (line.trim() === '') continue
    try {
      const parsed = JSON.parse(line) as Partial<RecordedProcessGroup>
      if (typeof parsed.pgid === 'number' && Number.isInteger(parsed.pgid) && parsed.pgid > 0) {
        const previous = byPgid.get(parsed.pgid)
        const startedAt =
          typeof parsed.startedAt === 'string' && parsed.startedAt !== ''
            ? parsed.startedAt
            : (previous?.startedAt ?? null)
        byPgid.set(parsed.pgid, { pgid: parsed.pgid, startedAt })
      }
    } catch {
      // Ignore truncated lines.
    }
  }
  return [...byPgid.values()]
}

export const signalProcessGroup = (pgid: number, signal: NodeJS.Signals): boolean => {
  try {
    process.kill(-pgid, signal)
    return true
  } catch {
    return false
  }
}

export const killChildGroup = (child: ChildProcess, signal: NodeJS.Signals = 'SIGTERM'): void => {
  if (child.pid !== undefined && signalProcessGroup(child.pid, signal)) return
  try {
    child.kill(signal)
  } catch {
    // Process already ended.
  }
}

const isReusedPid = async (pid: number, startedAt: string | null): Promise<boolean> => {
  if (startedAt === null || !pidAlive(pid)) return false
  const current = await processStart(pid)
  return current !== null && current !== startedAt
}

const waitUntilGroupsDead = async (pgids: number[], limitMs: number, pollMs: number): Promise<number[]> => {
  const interval = Math.max(1, Math.min(pollMs, limitMs))
  let elapsed = 0
  let remaining = pgids.filter(groupAlive)
  while (remaining.length > 0 && elapsed < limitMs) {
    const step = Math.min(interval, limitMs - elapsed)
    await delay(step)
    elapsed += step
    remaining = remaining.filter(groupAlive)
  }
  return remaining
}

export const killProcessGroups = async (
  groups: RecordedProcessGroup[],
  { graceMs = DEFAULT_GRACE_MS, pollMs = DEFAULT_POLL_MS, killWaitMs = DEFAULT_KILL_WAIT_MS }: CleanupOptions = {},
): Promise<void> => {
  if (groups.length === 0) return
  const targets: number[] = []
  for (const group of groups) {
    if (!groupAlive(group.pgid)) continue
    if (await isReusedPid(group.pgid, group.startedAt)) continue
    if (signalProcessGroup(group.pgid, 'SIGTERM')) targets.push(group.pgid)
  }
  if (targets.length === 0) return
  const survivors = await waitUntilGroupsDead(targets, graceMs, pollMs)
  if (survivors.length === 0) return
  for (const pgid of survivors) signalProcessGroup(pgid, 'SIGKILL')
  await waitUntilGroupsDead(survivors, killWaitMs, Math.min(pollMs, 20))
}

export const cleanupRunProcessGroups = (runDir: string, options?: CleanupOptions): Promise<void> =>
  killProcessGroups(readProcessGroups(runDir), options)

export const stopProcess = async (
  pid: number,
  {
    startedAt = null,
    graceMs = DEFAULT_STOP_RUN_GRACE_MS,
    pollMs = DEFAULT_POLL_MS,
    killWaitMs = DEFAULT_KILL_WAIT_MS,
  }: CleanupOptions & { startedAt?: string | null } = {},
): Promise<void> => {
  if (await isReusedPid(pid, startedAt)) return
  try {
    process.kill(pid, 'SIGTERM')
  } catch (error) {
    if (errorCode(error) === 'ESRCH') return
    throw error
  }
  const interval = Math.max(1, Math.min(pollMs, graceMs))
  let elapsed = 0
  while (pidAlive(pid) && elapsed < graceMs) {
    const step = Math.min(interval, graceMs - elapsed)
    await delay(step)
    elapsed += step
  }
  if (!pidAlive(pid)) return
  try {
    process.kill(pid, 'SIGKILL')
  } catch (error) {
    if (errorCode(error) === 'ESRCH') return
    throw error
  }
  const killInterval = Math.max(1, Math.min(20, killWaitMs))
  let killElapsed = 0
  while (pidAlive(pid) && killElapsed < killWaitMs) {
    const step = Math.min(killInterval, killWaitMs - killElapsed)
    await delay(step)
    killElapsed += step
  }
}
