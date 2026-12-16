import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { type AgentRequest, BackendError } from '../backends/backend.ts'
import { ClaudeCliBackend } from '../backends/claude-cli/claude-cli-backend.ts'
import { FakeBackend } from '../backends/fake-backend.ts'
import { inspectRun } from '../cli/runs.ts'
import { type JournalEvent, readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { claudeFixture, fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { failurePolicy } from './__cases__/failure-policy.cases.ts'
import { executeRun, resumeRun } from './execute-run.ts'
import type { AgentFailure, RunFailure } from './run-workflow.ts'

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
      throw new BackendError('error', 'claude -p failed with an API error', { failureReason: 'api-error' })
    case 'timeout':
      await sleep(slowAgentMs)
      return { ok: true }
    case 'claude-binary-missing':
      throw new BackendError('spawn-failed', 'the claude binary was not found', { failureReason: 'binary-not-found' })
    case 'claude-not-authenticated':
      throw new BackendError('spawn-failed', 'claude -p is not authenticated', { failureReason: 'not-authenticated' })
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
    test(`${c.id}: ${c.situation} gives ${c.agentResult} with reason ${c.nullReason} (${c.failureReason}), queued agents ${c.queuedAgents}, run ${c.runState} after ${c.backendCalls} backend call(s)`, async () => {
      const { backend, ends, runState } = await runSituation(c.situation)

      const [first] = ends('first')
      assert.deepEqual(
        {
          agentResult: first.output === null ? null : JSON.stringify(first.output),
          nullReason: first.reason ?? null,
          failureReason: first.failureReason ?? null,
          queuedAgents: queuedFate(backend, [...ends('q1'), ...ends('q2')]),
          runState,
          backendCalls: backend.requests.filter((request) => request.label === 'first').length,
        },
        {
          agentResult: c.agentResult,
          nullReason: c.nullReason,
          failureReason: c.failureReason,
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
    test(`perigee runs shows a run that ended by ${situation} as failed`, async () => {
      const { runPath } = await runSituation(situation)

      assert.equal(inspectRun(runPath).state, 'failed')
    })
  }

  test('perigee resume picks up a run cut by the usage limit, serving the earlier agents from the cache', async () => {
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

const endOf = (runPath: string) => {
  const { status, error, failure, agentFailures } = readJournal(join(runPath, 'journal.jsonl')).at(-1) as {
    status?: string
    error?: string
    failure?: RunFailure
    agentFailures?: AgentFailure[]
  }
  const metadata = JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8'))
  assert.deepEqual(
    { failure: metadata.failure, agentFailures: metadata.agentFailures },
    { failure, agentFailures },
    'run.json says what run-end says',
  )
  return { status, error, failure, agentFailures }
}

describe('the end of a run', () => {
  const runEnd = async (
    body: string,
    respond: (request: AgentRequest) => unknown,
    options: { budget?: number; maxAgents?: number; maxConcurrency?: number } = {},
  ) => {
    const stateDir = makeTempDir()
    const workflow = parseWorkflow(`export const meta = { name: 'end', description: 'x' }\n${body}`, '/repo/wf.mjs')
    await executeRun(workflow, {
      backend: new FakeBackend(respond),
      cwd: makeTempDir(),
      stateDir,
      agentTimeoutMs,
      ...options,
    }).catch(() => undefined)
    const [runId] = readdirSync(join(stateDir, 'runs'))
    return { stateDir, runId, ...endOf(join(stateDir, 'runs', runId)) }
  }

  const missingBinary = () => {
    throw new BackendError('spawn-failed', 'the claude binary was not found', { failureReason: 'binary-not-found' })
  }

  test('a run an agent failed says the reason, the agent and its phase, next to the error', async () => {
    const end = await runEnd("await agent('a', { label: 'plan', phase: 'Plan' })", missingBinary)

    assert.deepEqual(end.failure, { agentId: 'agent-1', label: 'plan', phase: 'Plan', reason: 'binary-not-found' })
    assert.equal(end.error, 'BackendError: the claude binary was not found')
  })

  test('a run the usage limit failed says the agent that hit it and when to retry', async () => {
    const retryAt = '2026-11-27T19:00:00.000Z'
    const end = await runEnd("await agent('a', { phase: 'Build' })\nawait agent('b')\nreturn 'fin'", (request) => {
      if (request.prompt === 'a') throw new BackendError('usage-limit', 'limit', { retryAt })
      return 'ok'
    })

    assert.deepEqual(end.failure, { agentId: 'agent-1', phase: 'Build', reason: 'usage-limit', retryAt })
    assert.deepEqual(
      end.agentFailures?.map(({ agentId, reason }) => `${agentId} ${reason}`),
      ['agent-1 usage-limit', 'agent-2 usage-limit'],
    )
    assert.equal(end.error, 'Error: the subscription usage limit was reached: resume the run once it resets')
  })

  test('a run that agents in parallel failed by the usage limit retries at the latest of their resets', async () => {
    const resets: Record<string, [number, string]> = {
      a: [10, '2026-11-27T19:00:00.000Z'],
      b: [40, '2026-11-27T21:00:00.000Z'],
      c: [70, '2026-11-27T20:00:00.000Z'],
    }
    const end = await runEnd("await parallel(['a', 'b', 'c'].map((p) => () => agent(p)))", async (request) => {
      const [delay, retryAt] = resets[request.prompt]
      await sleep(delay)
      throw new BackendError('usage-limit', 'limit', { retryAt })
    })

    assert.deepEqual(end.failure, { agentId: 'agent-1', reason: 'usage-limit', retryAt: '2026-11-27T21:00:00.000Z' })
  })

  test('the usage limit stays the reason when the script fails on the null it gave', async () => {
    const end = await runEnd("const plan = await agent('a')\nreturn plan.steps", () => {
      throw new BackendError('usage-limit', 'limit')
    })

    assert.equal(end.failure?.reason, 'usage-limit')
  })

  test('a run whose agent timed out and whose script went on says so when it completes', async () => {
    const end = await runEnd("const a = await agent('slow', { phase: 'Plan' })\nreturn a ?? 'without plan'", () =>
      sleep(slowAgentMs),
    )

    assert.deepEqual(
      { status: end.status, failure: end.failure, agentFailures: end.agentFailures },
      {
        status: 'completed',
        failure: undefined,
        agentFailures: [{ agentId: 'agent-1', phase: 'Plan', reason: 'timeout' }],
      },
    )
  })

  test('a run whose script fails after an agent timed out is a workflow error with the timeout next to it', async () => {
    const end = await runEnd("const a = await agent('slow')\nreturn a.steps", () => sleep(slowAgentMs))

    assert.deepEqual(
      { failure: end.failure, agentFailures: end.agentFailures },
      { failure: { reason: 'workflow-error' }, agentFailures: [{ agentId: 'agent-1', reason: 'timeout' }] },
    )
  })

  test('a run with no failed agent says nothing about failures', async () => {
    const end = await runEnd("return await agent('a')", () => 'ok')

    assert.deepEqual([end.failure, end.agentFailures], [undefined, undefined])
  })

  for (const [situation, body, options, reason] of [
    ['a script that throws', "throw new Error('boom')", {}, 'workflow-error'],
    ['a spent budget', "await agent('a')", { budget: 0 }, 'budget-exhausted'],
    ['too many agents', "await agent('a')\nawait agent('b')", { maxAgents: 1 }, 'agent-limit'],
  ] as const) {
    test(`a run that fails for ${situation} says ${reason}`, async () => {
      const end = await runEnd(body, () => 'ok', options)

      assert.deepEqual([end.status, end.failure], ['failed', { reason }])
    })
  }

  const journalOf = (stateDir: string, runId: string) => readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))

  // Every agent the run started has its agent-end before run-end, and run-end is the last event.
  const closedInOrder = (journal: JournalEvent[]) => {
    const runEndAt = journal.findIndex((event) => event.type === 'run-end')
    const started = journal.filter((event) => event.type === 'agent-start').map((event) => event.agentId)
    const ended = journal.slice(0, runEndAt).filter((event) => event.type === 'agent-end')
    return {
      last: runEndAt === journal.length - 1,
      unended: started.filter((id) => !ended.some((e) => e.agentId === id)),
    }
  }

  test('a script that chains agents it does not await ends after the agent-end of every agent it started', async () => {
    const { stateDir, runId, status } = await runEnd(
      "for (const p of ['a', 'b', 'c']) agent(p).then(() => agent(p + '2')).then(() => agent(p + '3'))\nreturn 'fin'",
      () => sleep(slowAgentMs),
      { maxConcurrency: 1 },
    )

    assert.equal(status, 'completed')
    assert.deepEqual(closedInOrder(journalOf(stateDir, runId)), { last: true, unended: [] })
    assert.equal(inspectRun(join(stateDir, 'runs', runId)).state, 'completed')
  })

  test('an agent in flight when another agent fails the run ends cancelled before run-end', async () => {
    const { stateDir, runId, failure } = await runEnd("agent('slow')\nawait agent('fatal')", async (request) => {
      if (request.prompt === 'slow') return sleep(slowAgentMs)
      throw new BackendError('spawn-failed', 'not logged in', { failureReason: 'not-authenticated' })
    })

    const journal = journalOf(stateDir, runId)
    assert.deepEqual(closedInOrder(journal), { last: true, unended: [] })
    assert.deepEqual(
      [failure, journal.find((event) => event.type === 'agent-end' && event.agentId === 'agent-1')?.reason],
      [{ agentId: 'agent-2', reason: 'not-authenticated' }, 'cancelled'],
    )
  })

  test('of two agents in parallel that fail the run, the failure names the first', async () => {
    const { failure, error } = await runEnd("await parallel([() => agent('a'), () => agent('b')])", async (request) => {
      await sleep(request.prompt === 'a' ? 10 : 40)
      throw new BackendError('spawn-failed', `failed ${request.prompt}`, {
        failureReason: request.prompt === 'a' ? 'not-authenticated' : 'binary-not-found',
      })
    })

    assert.deepEqual([failure, error], [{ agentId: 'agent-1', reason: 'not-authenticated' }, 'BackendError: failed a'])
  })

  test('a resumed run that completes keeps no failure of the attempt before', async () => {
    const { stateDir, runId } = await runEnd("return await agent('a')", () => {
      throw new BackendError('usage-limit', 'limit')
    })

    await resumeRun(runId, { backend: new FakeBackend(() => 'ok'), stateDir, warn: () => {} })

    assert.deepEqual(endOf(join(stateDir, 'runs', runId)).failure, undefined)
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

  test('a run whose claude agent timed out says so at its end, also when the run completes', async () => {
    process.env = fakeClaude({ FAKE_CLAUDE_DELAY_MS: '10000' }).env

    const { runPath } = await runWithClaude("const a = await agent('slow', { phase: 'Plan' })\nreturn a ?? 'none'", {
      agentTimeoutMs: 500,
    })

    assert.deepEqual(endOf(runPath), {
      status: 'completed',
      error: undefined,
      failure: undefined,
      agentFailures: [{ agentId: 'agent-1', phase: 'Plan', reason: 'timeout' }],
    })
  })

  test('a run whose claude agent hit the usage limit says the agent, its phase and the reset', async () => {
    process.env = fakeClaude({
      FAKE_CLAUDE_FIXTURE: claudeFixture('usage-limit.synthetic.jsonl'),
      FAKE_CLAUDE_EXIT_CODE: '1',
    }).env

    const { runPath, journal } = await runWithClaude("return await agent('hola', { label: 'build', phase: 'Build' })")

    const failure = {
      agentId: 'agent-1',
      label: 'build',
      phase: 'Build',
      reason: 'usage-limit',
      retryAt: new Date(1792962600 * 1000).toISOString(),
    }
    assert.deepEqual(endOf(runPath), {
      status: 'failed',
      error: 'Error: the subscription usage limit was reached: resume the run once it resets',
      failure,
      agentFailures: [failure],
    })
    assert.deepEqual([agentEnd(journal)?.failureReason, agentEnd(journal)?.retryAt], ['usage-limit', failure.retryAt])
  })

  test('a run whose claude is not logged in fails at its first agent with reason not-authenticated', async () => {
    process.env = fakeClaude({
      FAKE_CLAUDE_FIXTURE: claudeFixture('not-logged-in.jsonl'),
      FAKE_CLAUDE_EXIT_CODE: '1',
      FAKE_CLAUDE_KEEP_MODE: '1',
    }).env

    const { runPath } = await runWithClaude("await agent('uno')\nawait agent('dos')\nreturn 'fin'")

    const end = endOf(runPath)
    assert.deepEqual([end.status, end.failure], ['failed', { agentId: 'agent-1', reason: 'not-authenticated' }])
    assert.equal(end.error, 'BackendError: claude -p is not authenticated: Not logged in · Please run /login')
  })

  for (const [ending, body, status, failure] of [
    ['fails', "agent('slow', { label: 'slow' })\nthrow new Error('boom')", 'failed', { reason: 'workflow-error' }],
    ['completes', "agent('slow', { label: 'slow' })\nreturn 'fin'", 'completed', undefined],
  ] as const) {
    test(`a claude agent still running when the script ${ending} ends cancelled by perigee, not as a failure of the run`, async () => {
      process.env = fakeClaude({ FAKE_CLAUDE_DELAY_MS: '10000' }).env

      const { runPath, journal } = await runWithClaude(body)

      const slow = agentEnd(journal)
      assert.deepEqual([slow?.reason, slow?.failureReason, journal.at(-1)?.type], ['cancelled', 'cancelled', 'run-end'])
      assert.deepEqual(endOf(runPath), { status, error: endOf(runPath).error, failure, agentFailures: undefined })
    })
  }
})
