import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeBackend } from '../backends/fake-backend.ts'
import { inspectRun } from '../cli/runs.ts'
import { readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { makeTempDir } from '../testing/fake-claude.ts'
import { executeRun } from './execute-run.ts'

const SLOW_MS = 30_000
const STOP_AFTER_MS = 2_000
const META = "export const meta = { name: 'stop', description: 'workflow de prueba' }"

const WORKFLOW = `${META}
try {
  await parallel([() => agent('a', { label: 'lento-1' }), () => agent('b', { label: 'lento-2' })])
} finally {
  log('liberado')
  await agent('c', { label: 'limpieza' })
}
`

const stoppedRun = async (source: string) => {
  const stateDir = makeTempDir()
  const controller = new AbortController()
  const backend = new FakeBackend((request) => sleep(SLOW_MS, request.label, { signal: request.signal }))
  sleep(STOP_AFTER_MS).then(() => controller.abort())
  const outcome = await executeRun(parseWorkflow(source, '/repo/stop.mjs'), {
    backend,
    cwd: makeTempDir(),
    stateDir,
    signal: controller.signal,
  }).then(
    () => undefined,
    (error: unknown) => error,
  )
  const [runId] = readdirSync(join(stateDir, 'runs'))
  const runPath = join(stateDir, 'runs', runId)
  const journal = readJournal(join(runPath, 'journal.jsonl'))
  const end = (label: string) => journal.find((event) => event.type === 'agent-end' && event.label === label)
  return {
    outcome,
    backend,
    journal,
    end,
    runPath,
    runStatus: JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8')).status,
  }
}

describe('stop', () => {
  const run = stoppedRun(WORKFLOW)

  test('the agents in flight end in null with reason cancelled', async () => {
    const { end } = await run

    assert.deepEqual(
      ['lento-1', 'lento-2'].map((label) => [end(label)?.output, end(label)?.reason]),
      [
        [null, 'cancelled'],
        [null, 'cancelled'],
      ],
    )
  })

  test('the finally block logs after both cancellations', async () => {
    const { journal, end } = await run

    const released = journal.find((event) => event.type === 'log' && event.message === 'liberado')
    assert.ok(Number(released?.seq) > Math.max(Number(end('lento-1')?.seq), Number(end('lento-2')?.seq)))
  })

  test('an agent launched from the finally block ends in null with reason cancelled without reaching the backend', async () => {
    const { backend, end } = await run

    assert.deepEqual([end('limpieza')?.output, end('limpieza')?.reason], [null, 'cancelled'])
    assert.deepEqual(
      backend.requests.map((request) => request.label),
      ['lento-1', 'lento-2'],
    )
  })

  test('the run closes with run-end stopped and shows as stopped', async () => {
    const { journal, runPath, runStatus, outcome } = await run

    assert.equal(outcome, undefined)
    assert.deepEqual([journal.at(-1)?.type, journal.at(-1)?.status], ['run-end', 'stopped'])
    assert.equal(runStatus, 'stopped')
    assert.equal(inspectRun(runPath).state, 'stopped')
  })

  test('a script that throws after the stop still closes as stopped', async () => {
    const { journal, runStatus, outcome } = await stoppedRun(
      `${META}\nconst reply = await agent('a', { label: 'lento-1' })\nreturn reply.trim()\n`,
    )

    assert.match(String(outcome), /TypeError/)
    assert.deepEqual(
      [journal.at(-1)?.type, journal.at(-1)?.status, journal.at(-1)?.failure, journal.at(-1)?.agentFailures],
      ['run-end', 'stopped', undefined, undefined],
    )
    assert.equal(runStatus, 'stopped')
  })
})
