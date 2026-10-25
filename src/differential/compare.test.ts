import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readJournal } from '../journal/run-directory.ts'
import {
  type ClaudeCodeRunState,
  compare,
  formatTable,
  locateClaudeCodeRun,
  observeClaudeCode,
  observePerigeo,
} from './compare.ts'

type Event = { type: string } & Record<string, unknown>

const fixture = (name: string) => fileURLToPath(new URL(`../../test/fixtures/differential/${name}`, import.meta.url))

const claudeJournal = () => readJournal(fixture('claude-code/journal.jsonl')) as Event[]
const claudeState = (): ClaudeCodeRunState => JSON.parse(readFileSync(fixture('claude-code/run.json'), 'utf8'))
const claudeStream = () => readJournal(fixture('claude-code/stream.jsonl')) as Event[]
const perigeoJournal = () => readJournal(fixture('perigeo/journal.jsonl')) as Event[]

const resumeIndex = (journal: Event[]) => journal.findIndex((event) => event.type === 'run-resume')

const rowsFor = (journal: Event[], state = claudeState()) =>
  Object.fromEntries(
    compare(observeClaudeCode(claudeJournal(), state), observePerigeo(journal)).map((row) => [row.check, row.outcome]),
  )

const EXPECTED_AGENTS =
  '["fan-a@Fan","fan-c@Fan","pipe-x-1@Pipe","pipe-x-2@Pipe","pipe-y-1@Pipe","pipe-y-2@Pipe","seed@Seed","summary@Summary"]'

describe('differential comparison of the recorded runs', () => {
  test('both sides agree on values, agents, phases, resume, logs and run status', () => {
    const rows = compare(observeClaudeCode(claudeJournal(), claudeState()), observePerigeo(perigeoJournal()))
    assert.equal(
      formatTable(rows),
      ['result  ok', 'agents  ok', 'phases  ok', 'resume  ok', 'logs    ok', 'status  ok'].join('\n'),
    )
  })

  test('the summary text is left out of the compared value', () => {
    const journal = perigeoJournal()
    const runEnd = journal.findLast((event) => event.type === 'run-end') as Event
    runEnd.result = { ...(runEnd.result as object), summary: 'otro texto' }
    assert.equal(rowsFor(journal).result, 'ok')
  })

  test('a different returned value is reported with both sides', () => {
    const journal = perigeoJournal()
    const runEnd = journal.findLast((event) => event.type === 'run-end') as Event
    runEnd.result = { ...(runEnd.result as object), fan: [{ v: 'a' }, { v: 'b' }, { v: 'c' }] }
    assert.equal(
      rowsFor(journal).result,
      'Claude Code {"seed":{"n":3},"fan":[{"v":"a"},null,{"v":"c"}],"pipe":[{"s":"x-2"},{"s":"y-2"}]} ≠ ' +
        'perigeo {"seed":{"n":3},"fan":[{"v":"a"},{"v":"b"},{"v":"c"}],"pipe":[{"s":"x-2"},{"s":"y-2"}]}',
    )
  })

  test('both sides returning the same unexpected value is still a difference', () => {
    const state = claudeState()
    state.result = { ...state.result, pipe: [{ s: 'x-1' }, { s: 'y-1' }] }
    const journal = perigeoJournal()
    const runEnd = journal.findLast((event) => event.type === 'run-end') as Event
    runEnd.result = { ...(runEnd.result as object), pipe: [{ s: 'x-1' }, { s: 'y-1' }] }
    assert.equal(
      rowsFor(journal, state).result,
      'los dos {"seed":{"n":3},"fan":[{"v":"a"},null,{"v":"c"}],"pipe":[{"s":"x-1"},{"s":"y-1"}]}, ' +
        'se esperaba {"seed":{"n":3},"fan":[{"v":"a"},null,{"v":"c"}],"pipe":[{"s":"x-2"},{"s":"y-2"}]}',
    )
  })

  test('a log missing from the resumed run shows in logs', () => {
    const recorded = perigeoJournal()
    const journal = recorded.filter((event, index) => event.type !== 'log' || index < resumeIndex(recorded))
    assert.equal(rowsFor(journal).logs, 'Claude Code ["parallel[1] failed: b"] ≠ perigeo []')
  })

  test('an agent missing from one journal shows in agents', () => {
    const recorded = perigeoJournal()
    const journal = recorded.filter((event, index) => event.label !== 'fan-c' || index > resumeIndex(recorded))
    assert.equal(
      rowsFor(journal).agents,
      `Claude Code ${EXPECTED_AGENTS} ≠ perigeo ${EXPECTED_AGENTS.replace('"fan-c@Fan",', '')}`,
    )
  })

  test('an agent launched with an explicit phase counts in that phase', () => {
    const journal = perigeoJournal()
    const start = journal.find((event) => event.type === 'agent-start' && event.label === 'pipe-x-1') as Event
    start.phase = 'Fan'
    assert.equal(
      rowsFor(journal).agents,
      `Claude Code ${EXPECTED_AGENTS} ≠ perigeo ${EXPECTED_AGENTS.replace('pipe-x-1@Pipe', 'pipe-x-1@Fan')}`,
    )
  })

  test('phases opened in another order show in phases', () => {
    const journal = perigeoJournal()
    const firstRun = journal.slice(0, resumeIndex(journal)).filter((event) => event.type === 'phase')
    firstRun[1].title = 'Pipe'
    firstRun[2].title = 'Fan'
    assert.equal(
      rowsFor(journal).phases,
      'Claude Code ["Seed","Fan","Pipe","Summary"] ≠ perigeo ["Seed","Pipe","Fan","Summary"]',
    )
  })

  test('an agent that runs live on resume instead of from the cache shows in resume', () => {
    const journal = perigeoJournal()
    const seedEnd = journal
      .slice(resumeIndex(journal))
      .find((event) => event.type === 'agent-end' && event.label === 'seed') as Event
    delete seedEnd.cached
    assert.equal(
      rowsFor(journal).resume,
      'Claude Code {"cached":["fan-a","fan-c","pipe-x-1","pipe-x-2","pipe-y-1","pipe-y-2","seed"],"live":["summary"]} ≠ ' +
        'perigeo {"cached":["fan-a","fan-c","pipe-x-1","pipe-x-2","pipe-y-1","pipe-y-2"],"live":["seed","summary"]}',
    )
  })

  test('a Claude Code resume that serves summary from the cache shows in resume', () => {
    const state = claudeState()
    const summary = state.workflowProgress.find((entry) => entry.label === 'summary') as { cached?: boolean }
    summary.cached = true
    assert.match(rowsFor(perigeoJournal(), state).resume, /^Claude Code \{"cached":\[.*"summary"\],"live":\[\]\} ≠/)
  })
})

const workflowCall = (event: Event) =>
  (event.message as { content: { name?: string }[] }).content.some((block) => block.name === 'Workflow')

const recordedRunId = (): string => JSON.parse(readFileSync(fixture('claude-code/run.json'), 'utf8')).runId

describe('locating the Claude Code run from the claude -p stream', () => {
  test('the journal sits in the transcript dir and the run state in the session workflows dir', () => {
    const { runId, journalPath, statePath } = locateClaudeCodeRun(claudeStream())
    assert.equal(runId, recordedRunId())
    assert.match(journalPath, new RegExp(`^/.+/subagents/workflows/${runId}/journal\\.jsonl$`))
    assert.equal(statePath, join(journalPath, '../../../..', 'workflows', `${runId}.json`))
  })

  test('an orchestrator that never calls Workflow fails saying so', () => {
    const stream = claudeStream().filter((event) => event.type !== 'assistant' || !workflowCall(event))
    assert.throws(() => locateClaudeCodeRun(stream), /el orquestador de claude -p no llamó a la herramienta Workflow/)
  })

  test('an orchestrator that launches the workflow but never resumes it fails saying so', () => {
    const stream = claudeStream()
    const resumeCall = stream.findLast((event) => event.type === 'assistant' && workflowCall(event))
    assert.throws(
      () => locateClaudeCodeRun(stream.filter((event) => event !== resumeCall)),
      new RegExp(`no reanudó ${recordedRunId()} con resumeFromRunId`),
    )
  })

  test('a Workflow call that does not launch a run fails with the tool answer', () => {
    const stream = claudeStream()
    const launch = stream.find((event) => event.type === 'user') as Event
    const [result] = (launch.message as { content: { content: unknown }[] }).content
    result.content = 'Workflow is not available'
    assert.throws(
      () => locateClaudeCodeRun(stream),
      /la herramienta Workflow no lanzó la ejecución: Workflow is not available/,
    )
  })
})
