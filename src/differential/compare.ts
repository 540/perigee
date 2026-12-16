import { join, resolve } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

type Event = { type: string } & Record<string, unknown>

type ClaudeCodeAgent = { type: string; label: string; agentId: string; cached?: boolean }

export type ClaudeCodeRunState = {
  status: string
  result: Record<string, unknown>
  logs: string[]
  workflowProgress: ClaudeCodeAgent[]
}

export type Observation = {
  result: unknown
  agents: string[]
  phases: string[]
  resume: { cached: string[]; live: string[] }
  logs: string[]
  status: string
}

export type Row = { check: string; outcome: string }

const EXPECTED_AGENTS = [
  'seed@Seed',
  'fan-a@Fan',
  'fan-c@Fan',
  'pipe-x-1@Pipe',
  'pipe-x-2@Pipe',
  'pipe-y-1@Pipe',
  'pipe-y-2@Pipe',
  'summary@Summary',
]

const expectations: Partial<Record<keyof Observation, unknown>> = {
  result: { seed: { n: 3 }, fan: [{ v: 'a' }, null, { v: 'c' }], pipe: [{ s: 'x-2' }, { s: 'y-2' }] },
  agents: EXPECTED_AGENTS.toSorted(),
  phases: ['Seed', 'Fan', 'Pipe', 'Summary'],
  resume: {
    cached: EXPECTED_AGENTS.slice(0, -1)
      .map((agent) => agent.split('@')[0])
      .toSorted(),
    live: ['summary'],
  },
}

const withoutSummary = ({ summary, ...rest }: Record<string, unknown>) => rest

const unique = (values: string[]) => [...new Set(values)]

export const observeClaudeCode = (journal: Event[], state: ClaudeCodeRunState): Observation => {
  const progress = state.workflowProgress.filter((entry) => entry.type === 'workflow_agent')
  const liveIds = new Set(progress.filter((agent) => !agent.cached).map((agent) => agent.agentId))
  const started = journal.filter((event) => event.type === 'started')
  const firstRun = started.filter((event) => !liveIds.has(String(event.agentId)))
  return {
    result: withoutSummary(state.result),
    agents: firstRun.map((event) => `${event.label}@${event.phase}`).toSorted(),
    phases: unique(firstRun.map((event) => String(event.phase))),
    resume: {
      cached: progress
        .filter((agent) => agent.cached)
        .map((agent) => agent.label)
        .toSorted(),
      live: started
        .filter((event) => liveIds.has(String(event.agentId)))
        .map((event) => String(event.label))
        .toSorted(),
    },
    logs: state.logs,
    status: state.status,
  }
}

export const observePerigee = (journal: Event[]): Observation => {
  const resumeAt = journal.findIndex((event) => event.type === 'run-resume')
  const firstRun = journal.slice(0, resumeAt)
  const resumed = journal.slice(resumeAt)
  const runEnd = resumed.findLast((event) => event.type === 'run-end') as Event
  let phase = ''
  const agents: string[] = []
  for (const event of firstRun) {
    if (event.type === 'phase') phase = String(event.title)
    if (event.type === 'agent-start') agents.push(`${event.label}@${event.phase ?? phase}`)
  }
  const ends = resumed.filter((event) => event.type === 'agent-end')
  const labelsOf = (events: Event[]) => events.map((event) => String(event.label)).toSorted()
  return {
    result: withoutSummary(runEnd.result as Record<string, unknown>),
    agents: agents.toSorted(),
    phases: firstRun.filter((event) => event.type === 'phase').map((event) => String(event.title)),
    resume: {
      cached: labelsOf(ends.filter((event) => event.cached)),
      live: labelsOf(ends.filter((event) => !event.cached)),
    },
    logs: resumed.filter((event) => event.type === 'log').map((event) => String(event.message)),
    status: String(runEnd.status),
  }
}

const show = (value: unknown) => JSON.stringify(value)

export const compare = (claudeCode: Observation, perigee: Observation): Row[] =>
  (Object.keys(claudeCode) as (keyof Observation)[]).map((check) => {
    const a = claudeCode[check]
    const b = perigee[check]
    const expected = expectations[check] ?? a
    if (!isDeepStrictEqual(a, b)) return { check, outcome: `Claude Code ${show(a)} ≠ perigee ${show(b)}` }
    if (!isDeepStrictEqual(a, expected)) return { check, outcome: `los dos ${show(a)}, se esperaba ${show(expected)}` }
    return { check, outcome: 'ok' }
  })

export const formatTable = (rows: Row[]) => {
  const width = Math.max(...rows.map((row) => row.check.length))
  return rows.map((row) => `${row.check.padEnd(width)}  ${row.outcome}`).join('\n')
}

type ToolUse = { type: string; id: string; name: string; input: Record<string, unknown> }

type ToolResult = { type: string; tool_use_id: string; content: string | { text: string }[] }

const contentOf = (events: Event[], type: string) =>
  events
    .filter((event) => event.type === type)
    .flatMap((event) => (event.message as { content: unknown[] }).content)
    .filter((block): block is Record<string, unknown> => typeof block === 'object')

const textOf = (result: ToolResult) =>
  typeof result.content === 'string' ? result.content : result.content.map((part) => part.text).join('')

export const locateClaudeCodeRun = (stream: Event[]) => {
  const calls = contentOf(stream, 'assistant').filter(
    (block) => block.type === 'tool_use' && block.name === 'Workflow',
  ) as ToolUse[]
  const finalText = stream.findLast((event) => event.type === 'result')?.result
  if (calls.length === 0)
    throw new Error(`el orquestador de claude -p no llamó a la herramienta Workflow; respondió: ${finalText}`)
  const results = contentOf(stream, 'user') as ToolResult[]
  const launched = textOf(results.find((result) => result.tool_use_id === calls[0].id) as ToolResult)
  const runId = /^Run ID: (.+)$/m.exec(launched)?.[1]
  if (runId === undefined) throw new Error(`la herramienta Workflow no lanzó la ejecución: ${launched}`)
  const transcriptDir = (/^Transcript dir: (.+)$/m.exec(launched) as RegExpExecArray)[1]
  if (!calls.some((call) => call.input.resumeFromRunId === runId))
    throw new Error(`el orquestador de claude -p no reanudó ${runId} con resumeFromRunId`)
  return {
    runId,
    journalPath: join(transcriptDir, 'journal.jsonl'),
    statePath: join(resolve(transcriptDir, '../../..'), 'workflows', `${runId}.json`),
  }
}
