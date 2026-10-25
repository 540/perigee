import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { BackendError } from '../backends/backend.ts'
import { ClaudeCliBackend } from '../backends/claude-cli/claude-cli-backend.ts'
import { FakeBackend } from '../backends/fake-backend.ts'
import { inspectRun } from '../cli/runs.ts'
import { type JournalEvent, readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { claudeFixture, fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { failurePolicy } from './__cases__/failure-policy.cases.ts'
import { executeRun, resumeRun } from './execute-run.ts'

const { agentTimeoutMs, slowAgentMs } = failurePolicy.fixtures

const WORKFLOW = `export const meta = { name: 'failure-policy', description: 'workflow de prueba' }
try {
  await agent('first', { label: 'first' })
  await parallel([() => agent('q1', { label: 'q1' }), () => agent('q2', { label: 'q2' })])
  log('return')
  return 'fin'
} finally {
  log('finally')
}
`

const firstAgent = async (situation: string) => {
  switch (situation) {
    case 'success':
      return { ok: true }
    case 'api-error-after-cli-retries':
      throw new BackendError('error', 'claude -p failed with an API error')
    case 'timeout':
      await sleep(slowAgentMs)
      return { ok: true }
    case 'claude-binary-missing':
      throw new BackendError('spawn-failed', 'the claude binary was not found')
    default:
      throw new BackendError(situation as 'schema-mismatch' | 'usage-limit', situation)
  }
}

const runSituation = async (situation: string) => {
  const stateDir = makeTempDir()
  const backend = new FakeBackend((request) => (request.label === 'first' ? firstAgent(situation) : request.label))
  const outcome = await executeRun(parseWorkflow(WORKFLOW, '/repo/wf.mjs'), {
    backend,
    cwd: makeTempDir(),
    stateDir,
    agentTimeoutMs,
  }).then(
    () => undefined,
    (error: unknown) => error,
  )
  const [runId] = readdirSync(join(stateDir, 'runs'))
  const runPath = join(stateDir, 'runs', runId)
  const journal = readJournal(join(runPath, 'journal.jsonl'))
  const ends = (label: string) => journal.filter((event) => event.type === 'agent-end' && event.label === label)
  return {
    outcome,
    backend,
    journal,
    ends,
    runPath,
    runState: JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8')).status,
  }
}

const queuedFate = (backend: FakeBackend, queuedEnds: JournalEvent[]) => {
  if (backend.requests.some((request) => request.label === 'q1' || request.label === 'q2')) return 'launched'
  if (queuedEnds.length === 0) return 'not-launched'
  return queuedEnds.every((event) => event.output === null && event.reason === 'usage-limit')
    ? 'null-usage-limit'
    : 'mixed'
}

const logs = (journal: JournalEvent[]) => journal.filter((event) => event.type === 'log').map((event) => event.message)

describe('failure policy', () => {
  for (const c of failurePolicy.cases) {
    test(`${c.id}: ${c.situation} gives ${c.agentResult} with reason ${c.nullReason}, queued agents ${c.queuedAgents}, run ${c.runState} after ${c.backendCalls} backend call(s)`, async () => {
      const { backend, ends, runState } = await runSituation(c.situation)

      const [first] = ends('first')
      assert.deepEqual(
        {
          agentResult: first.output === null ? null : JSON.stringify(first.output),
          nullReason: first.reason ?? null,
          queuedAgents: queuedFate(backend, [...ends('q1'), ...ends('q2')]),
          runState,
          backendCalls: backend.requests.filter((request) => request.label === 'first').length,
        },
        {
          agentResult: c.agentResult,
          nullReason: c.nullReason,
          queuedAgents: c.queuedAgents,
          runState: c.runState,
          backendCalls: c.backendCalls,
        },
      )
    })
  }

  test('a missing claude binary aborts the script before it returns and says the binary was not found', async () => {
    const { outcome, journal } = await runSituation('claude-binary-missing')

    assert.match(String(outcome), /claude binary was not found/)
    assert.deepEqual(logs(journal), ['finally'])
  })

  test('after the usage limit the script runs its course, its finally blocks included, and the run fails', async () => {
    const { outcome, journal } = await runSituation('usage-limit')

    assert.match(String(outcome), /usage limit/)
    assert.deepEqual(logs(journal), ['return', 'finally'])
  })

  for (const situation of ['usage-limit', 'claude-binary-missing']) {
    test(`perigeo runs shows a run that ended by ${situation} as failed`, async () => {
      const { runPath } = await runSituation(situation)

      assert.equal(inspectRun(runPath).state, 'failed')
    })
  }

  test('perigeo resume picks up a run cut by the usage limit, serving the earlier agents from the cache', async () => {
    const stateDir = makeTempDir()
    const workflow = parseWorkflow(
      "export const meta = { name: 'limit', description: 'x' }\nconst before = await agent('before', { label: 'before' })\nconst after = await agent('after', { label: 'after' })\nreturn [before, after].join(' ')",
      '/repo/wf.mjs',
    )
    const limited = new FakeBackend((request) => {
      if (request.label === 'after') throw new BackendError('usage-limit', 'limit')
      return request.label
    })
    await assert.rejects(executeRun(workflow, { backend: limited, cwd: makeTempDir(), stateDir }), /usage limit/)
    const [runId] = readdirSync(join(stateDir, 'runs'))
    const backend = new FakeBackend((request) => request.label)

    const { result } = await resumeRun(runId, { backend, stateDir, warn: () => {} })

    const cached = readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))
      .filter((event) => event.type === 'agent-end' && event.cached)
      .map((event) => event.label)
    assert.deepEqual(
      { result, launched: backend.requests.map((request) => request.label), cached },
      { result: 'before after', launched: ['after'], cached: ['before'] },
    )
    assert.equal(inspectRun(join(stateDir, 'runs', runId)).state, 'completed')
  })

  test('a missing claude binary aborts the run even when the agent runs inside parallel()', async () => {
    const stateDir = makeTempDir()
    const backend = new FakeBackend((request) => {
      if (request.label === 'a') throw new BackendError('spawn-failed', 'the claude binary was not found')
      return sleep(20)
    })
    const workflow = parseWorkflow(
      "export const meta = { name: 'abort', description: 'x' }\nawait parallel([() => agent('a', { label: 'a' }), () => agent('b')])\nlog('after')\nawait agent('c', { label: 'c' })",
      '/repo/wf.mjs',
    )

    await assert.rejects(executeRun(workflow, { backend, cwd: makeTempDir(), stateDir }), /claude binary was not found/)
    const [runId] = readdirSync(join(stateDir, 'runs'))
    assert.equal(
      backend.requests.some((request) => request.label === 'c'),
      false,
    )
    assert.equal(inspectRun(join(stateDir, 'runs', runId)).state, 'failed')
  })
})

describe('failure policy with claude -p', () => {
  const originalEnv = process.env

  afterEach(() => {
    process.env = originalEnv
  })

  const runWithClaude = async (body: string, options: { agentTimeoutMs?: number } = {}) => {
    const stateDir = makeTempDir()
    const workflow = parseWorkflow(`export const meta = { name: 'claude', description: 'x' }\n${body}`, '/repo/wf.mjs')
    const outcome = await executeRun(workflow, {
      backend: new ClaudeCliBackend(),
      cwd: makeTempDir(),
      stateDir,
      ...options,
    }).then(
      () => undefined,
      (error: unknown) => error,
    )
    const [runId] = readdirSync(join(stateDir, 'runs'))
    const runPath = join(stateDir, 'runs', runId)
    return { outcome, runPath, journal: readJournal(join(runPath, 'journal.jsonl')) }
  }

  const agentEnd = (journal: JournalEvent[]) => journal.find((event) => event.type === 'agent-end')

  test('a timed out agent leaves no claude process alive and ends in null with reason timeout', async () => {
    const fake = fakeClaude({ FAKE_CLAUDE_DELAY_MS: '10000' })
    process.env = fake.env

    const { journal } = await runWithClaude("return await agent('slow')", { agentTimeoutMs: 1000 })
    await sleep(100)

    assert.equal(agentEnd(journal)?.reason, 'timeout')
    assert.throws(() => process.kill(fake.calls()[0].pid, 0), /ESRCH/)
  })

  test('an output claude -p cannot classify is saved under unclassified/<label>.jsonl and ends in null with reason error', async () => {
    const interrupted = claudeFixture('interrupted.jsonl')
    process.env = fakeClaude({ FAKE_CLAUDE_FIXTURE: interrupted, FAKE_CLAUDE_EXIT_CODE: '1' }).env

    const { runPath, journal } = await runWithClaude("return await agent('hola', { label: 'reloj' })")

    assert.equal(agentEnd(journal)?.reason, 'error')
    assert.equal(readFileSync(join(runPath, 'unclassified', 'reloj.jsonl'), 'utf8'), readFileSync(interrupted, 'utf8'))
  })

  test('a missing claude binary fails the run saying the binary was not found', async () => {
    process.env = { ...originalEnv, PATH: makeTempDir() }

    const { outcome, runPath } = await runWithClaude("await agent('hola')\nreturn 'fin'")

    assert.match(String(outcome), /claude binary was not found/)
    assert.equal(JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8')).status, 'failed')
  })
})
