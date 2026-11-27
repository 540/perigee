import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout } from 'node:timers/promises'
import type { JournalEvent } from '../journal/run-directory.ts'
import { inspectRun } from './runs.ts'

export type WatchOutput = { tty: boolean; write: (text: string) => void }

const POLL_MS = 100

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`

const agentName = (event: JournalEvent) =>
  [event.label ?? event.agentId, event.backend].filter((part) => part !== undefined).join('  ')

const denials = (event: JournalEvent) => {
  const counts = Object.entries((event.permissionDenials ?? {}) as Record<string, number>)
  return counts.length === 0 ? undefined : `denied ${counts.map(([tool, count]) => `${tool}:${count}`).join(' ')}`
}

const usage = (event: JournalEvent) =>
  [
    `${event.inputTokens}/${event.outputTokens} tokens`,
    `cache ${event.cacheReadTokens}/${event.cacheWriteTokens}`,
    event.costUsd === null ? undefined : `$${Number(event.costUsd).toFixed(4)}`,
    denials(event),
  ]
    .filter((part) => part !== undefined)
    .join('  ')

// The finer failureReason goes next to the reason when it says more.
const nullReason = ({ reason, failureReason }: JournalEvent) =>
  failureReason === undefined || failureReason === reason ? reason : `${reason}: ${failureReason}`

const agentOutcome = (event: JournalEvent) => {
  if (event.cached === true) return 'ok  cached'
  return event.output === null
    ? `null (${nullReason(event)})  ${seconds(Number(event.durationMs))}`
    : `ok  ${seconds(Number(event.durationMs))}  ${usage(event)}`
}

const formatValue = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value))

type Failure = { reason: string; agentId?: string; phase?: string; retryAt?: string }

const failureLine = (failure: Failure | undefined) => {
  if (failure === undefined) return undefined
  const where = [
    failure.agentId,
    failure.phase === undefined ? undefined : `phase ${failure.phase}`,
    failure.retryAt === undefined ? undefined : `retry at ${failure.retryAt}`,
  ].filter((part) => part !== undefined)
  return `failure: ${failure.reason}${where.length === 0 ? '' : ` (${where.join(', ')})`}`
}

const agentFailuresLine = (failures: Failure[] | undefined) =>
  failures === undefined ? undefined : `failed agents: ${failures.map((f) => `${f.agentId} ${f.reason}`).join(', ')}`

const runEnd = (event: JournalEvent) =>
  [
    event.status,
    event.error,
    event.result === undefined ? undefined : formatValue(event.result),
    failureLine(event.failure as Failure | undefined),
    agentFailuresLine(event.agentFailures as Failure[] | undefined),
  ]
    .filter((part) => part !== undefined)
    .join('  ')

const unmatchedRoute = (event: JournalEvent) => `${event.section}[${event.index}] ${JSON.stringify(event.match)}`

export const renderLine = (event: JournalEvent) => {
  const detail: Record<string, () => string> = {
    'run-start': () => String(event.runId),
    phase: () => String(event.title),
    log: () => String(event.message),
    'agent-start': () => agentName(event),
    'agent-end': () => `${agentName(event)}  ${agentOutcome(event)}`,
    'unmatched-route': () => unmatchedRoute(event),
    'run-end': () => runEnd(event),
  }
  return [event.type, detail[event.type]?.()].filter((part) => part !== undefined).join(' ')
}

export const renderTree = (runId: string, state: string, events: JournalEvent[], now: number) => {
  const lines = [`${runId}  ${state}`]
  const ends = new Map(events.filter((event) => event.type === 'agent-end').map((event) => [event.agentId, event]))
  for (const event of events) {
    if (event.type === 'phase') lines.push(String(event.title))
    if (event.type === 'log') lines.push(`  · ${event.message}`)
    if (event.type === 'unmatched-route') lines.push(`unmatched route ${unmatchedRoute(event)}`)
    if (event.type !== 'agent-start') continue
    const end = ends.get(event.agentId)
    if (end === undefined) lines.push(`  … ${agentName(event)}  running ${seconds(now - Date.parse(event.at))}`)
    else lines.push(`  ${end.output === null ? '✗' : '✓'} ${agentName(event)}  ${agentOutcome(end)}`)
  }
  const last = events.at(-1)
  if (last?.type === 'run-end') lines.push(`run ${runEnd(last)}`)
  return lines
}

export const watchRun = async (runDir: string, { tty, write }: WatchOutput) => {
  if (!existsSync(join(runDir, 'journal.jsonl'))) throw new Error(`unknown run: ${runDir}`)
  let printed = 0
  let drawn = 0
  for (;;) {
    const { metadata, events, state } = inspectRun(runDir)
    if (tty) {
      const lines = renderTree(metadata.runId, state, events, Date.now())
      write(`${drawn ? `\x1b[${drawn}F\x1b[J` : ''}${lines.join('\n')}\n`)
      drawn = lines.length
    } else {
      for (const event of events.slice(printed)) write(`${renderLine(event)}\n`)
      printed = events.length
    }
    if (state !== 'running') return state
    await setTimeout(POLL_MS)
  }
}
