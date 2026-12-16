import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeBackend } from '../backends/fake-backend.ts'
import { readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import type { RouteRule, Routes } from '../routes/routes.ts'
import { makeTempDir } from '../testing/fake-claude.ts'
import { executeRun, resumeRun } from './execute-run.ts'
import { type RunOptions, runWorkflow } from './run-workflow.ts'

const META = "export const meta = { name: 'implement', description: 'workflow de prueba' }\n"

const backends = (options: { maxConcurrency?: number } = {}) => ({
  claude: new FakeBackend(() => 'claude', { name: 'claude-cli', ...options }),
  codex: new FakeBackend(() => 'codex', { name: 'codex-cli', ...options }),
})

const routesOf = (sections: Record<string, RouteRule[]>): Routes => ({ path: '/repo/.perigee/routes.json', sections })

const routed = (
  pair: ReturnType<typeof backends>,
  sections: Record<string, RouteRule[]>,
  extra: Partial<RunOptions> = {},
): Omit<RunOptions, 'cwd'> => ({
  backend: pair.claude,
  defaultModel: 'sonnet',
  backends: {
    'claude-cli': { backend: pair.claude, defaultModel: 'sonnet' },
    'codex-cli': { backend: pair.codex, defaultModel: 'gpt-default' },
  },
  routes: routesOf(sections),
  ...extra,
})

const run = (body: string, options: Omit<RunOptions, 'cwd'>) =>
  runWorkflow(parseWorkflow(META + body, '/repo/wf.mjs'), { ...options, cwd: makeTempDir() })

const models = (backend: FakeBackend) => backend.requests.map((request) => request.model)

const TO_CODEX = { implement: [{ match: { label: 'cheap' }, backend: 'codex-cli' }] }

describe('routing of agent() by the routes file', () => {
  test('a rule with backend and model runs the agent there with the model of the rule over the call model', async () => {
    const pair = backends()

    const result = await run(
      "return await agent('revisa', { label: 'cheap', model: 'opus' })",
      routed(pair, { implement: [{ match: { label: 'cheap' }, backend: 'codex-cli', model: 'gpt-6-luna' }] }),
    )

    assert.equal(result, 'codex')
    assert.deepEqual(models(pair.codex), ['gpt-6-luna'])
    assert.deepEqual(pair.claude.requests, [])
  })

  test('a rule with no model gives the call model, else the default model of the routed backend', async () => {
    const pair = backends()

    await run(
      "await agent('uno', { label: 'cheap', model: 'haiku' })\nawait agent('dos', { label: 'cheap' })",
      routed(pair, TO_CODEX),
    )

    assert.deepEqual(models(pair.codex), ['haiku', 'gpt-default'])
  })

  test('a rule with no backend runs the agent on the default backend with the model of the rule', async () => {
    const pair = backends()

    await run(
      "await agent('uno', { model: 'haiku' })",
      routed(pair, { '*': [{ match: { model: 'haiku' }, model: 'claude-haiku-5-5' }] }),
    )

    assert.deepEqual(models(pair.claude), ['claude-haiku-5-5'])
    assert.deepEqual(pair.codex.requests, [])
  })

  test('an agent that no rule matches runs on the default backend with the call model or the default model', async () => {
    const pair = backends()

    await run("await agent('uno')\nawait agent('dos', { label: 'other', model: 'opus' })", routed(pair, TO_CODEX))

    assert.deepEqual(models(pair.claude), ['sonnet', 'opus'])
    assert.deepEqual(pair.codex.requests, [])
  })

  test('with no routes every agent runs on the default backend', async () => {
    const pair = backends()

    await run("await agent('uno', { label: 'cheap' })", routed(pair, {}, { routes: undefined }))

    assert.deepEqual(models(pair.claude), ['sonnet'])
  })

  test('the phase selector matches the phase option that the journal records for the agent', async () => {
    const pair = backends()

    await run(
      "phase('Review')\nawait agent('uno')\nawait agent('dos', { phase: 'Review' })",
      routed(pair, { implement: [{ match: { phase: 'Review' }, backend: 'codex-cli' }] }),
    )

    assert.equal(pair.claude.requests[0].prompt, 'uno')
    assert.equal(pair.codex.requests[0].prompt, 'dos')
  })

  test('the agentType and model selectors match the options of the call as written', async () => {
    const pair = backends()

    await run(
      "await agent('uno', { agentType: 'acme:reviewer' })\nawait agent('dos', { model: 'haiku' })\nawait agent('tres')",
      routed(pair, {
        '*': [
          { match: { agentType: 'acme:*' }, backend: 'codex-cli' },
          { match: { model: 'haiku' }, backend: 'codex-cli' },
        ],
      }),
    )

    assert.deepEqual(
      pair.codex.requests.map((request) => request.prompt),
      ['uno', 'dos'],
    )
    assert.deepEqual(models(pair.codex), ['gpt-default', 'haiku'])
  })

  test('each backend keeps its own concurrency limit', async () => {
    const slow = () => sleep(20).then(() => 'ok')
    const claude = new FakeBackend(slow, { name: 'claude-cli', maxConcurrency: 1 })
    const codex = new FakeBackend(slow, { name: 'codex-cli', maxConcurrency: 1 })
    let inFlight = 0
    let maxInFlight = 0
    const counted = (backend: FakeBackend) => ({
      name: backend.name,
      maxConcurrency: backend.maxConcurrency,
      run: async (request: Parameters<FakeBackend['run']>[0]) => {
        maxInFlight = Math.max(maxInFlight, ++inFlight)
        return backend.run(request).finally(() => inFlight--)
      },
    })
    const claudeCounted = counted(claude)
    const codexCounted = counted(codex)

    await run("await parallel([0, 1, 2, 3].map((i) => () => agent('a' + i, i % 2 ? { label: 'cheap' } : {})))", {
      backend: claudeCounted,
      backends: { 'claude-cli': { backend: claudeCounted }, 'codex-cli': { backend: codexCounted } },
      routes: routesOf(TO_CODEX),
    })

    assert.equal(claude.maxInFlight, 1)
    assert.equal(codex.maxInFlight, 1)
    assert.equal(maxInFlight, 2)
  })

  test('an agent that waits for its backend does not hold a global slot', async () => {
    const finished: string[] = []
    const codexStarted = Promise.withResolvers<void>()
    const claude = new FakeBackend(
      async () => {
        await Promise.race([codexStarted.promise, sleep(300)])
        finished.push('claude')
        return 'ok'
      },
      { name: 'claude-cli', maxConcurrency: 1 },
    )
    const codex = new FakeBackend(
      async () => {
        codexStarted.resolve()
        finished.push('codex')
        return 'ok'
      },
      { name: 'codex-cli', maxConcurrency: 1 },
    )

    await run("await parallel([() => agent('a0'), () => agent('a1'), () => agent('b', { label: 'cheap' })])", {
      backend: claude,
      maxConcurrency: 2,
      backends: { 'claude-cli': { backend: claude }, 'codex-cli': { backend: codex } },
      routes: routesOf(TO_CODEX),
    })

    assert.equal(finished[0], 'codex')
  })

  test('the global limit applies to the agents of every backend', async () => {
    let inFlight = 0
    let maxInFlight = 0
    const slow = async () => {
      maxInFlight = Math.max(maxInFlight, ++inFlight)
      await sleep(20)
      inFlight--
      return 'ok'
    }
    const claude = new FakeBackend(slow, { name: 'claude-cli' })
    const codex = new FakeBackend(slow, { name: 'codex-cli' })

    await run("await parallel([0, 1, 2, 3].map((i) => () => agent('a' + i, i % 2 ? { label: 'cheap' } : {})))", {
      backend: claude,
      maxConcurrency: 1,
      backends: { 'claude-cli': { backend: claude }, 'codex-cli': { backend: codex } },
      routes: routesOf(TO_CODEX),
    })

    assert.equal(codex.requests.length, 2)
    assert.equal(maxInFlight, 1)
  })
})

describe('routes across a run and its resume', () => {
  const body = "return await agent('revisa', { label: 'cheap' })"
  const rule = (backend: string, model: string) => ({ implement: [{ match: { label: 'cheap' }, backend, model }] })

  test('resume reuses a routed agent only while its backend and model stay the same', async () => {
    const cwd = makeTempDir()
    const stateDir = makeTempDir()
    await executeRun(parseWorkflow(META + body, join(cwd, 'wf.mjs')), {
      ...routed(backends(), rule('codex-cli', 'gpt-6-luna')),
      cwd,
      stateDir,
    })
    const [runId] = readdirSync(join(stateDir, 'runs'))
    const resumeWith = async (sections: Record<string, RouteRule[]>) => {
      const pair = backends()
      await resumeRun(runId, { ...routed(pair, sections), stateDir, warn: () => {} })
      return pair
    }

    const same = await resumeWith(rule('codex-cli', 'gpt-6-luna'))
    assert.equal(same.codex.requests.length + same.claude.requests.length, 0)

    const otherModel = await resumeWith(rule('codex-cli', 'gpt-6.1-sol'))
    assert.deepEqual(models(otherModel.codex), ['gpt-6.1-sol'])

    const otherBackend = await resumeWith(rule('claude-cli', 'gpt-6.1-sol'))
    assert.deepEqual(models(otherBackend.claude), ['gpt-6.1-sol'])

    const noRoutes = await resumeWith({})
    assert.deepEqual(models(noRoutes.claude), ['sonnet'])
  })

  test('the journal records each applicable rule that matched no agent before run-end, also when the run fails', async () => {
    const stateDir = makeTempDir()
    const sections = {
      '*': [{ match: { model: 'haiku' }, backend: 'codex-cli' }],
      implement: [
        { match: { label: 'cheap' }, backend: 'codex-cli' },
        { match: { label: 'review:security' }, model: 'gpt-6.1-sol' },
      ],
      review: [{ match: {}, model: 'never-reported' }],
    }

    const { runId } = await executeRun(parseWorkflow(META + body, '/repo/wf.mjs'), {
      ...routed(backends(), sections),
      cwd: makeTempDir(),
      stateDir,
    })
    const failed = executeRun(parseWorkflow(`${META}throw new Error('boom')`, '/repo/wf.mjs'), {
      ...routed(backends(), sections),
      cwd: makeTempDir(),
      stateDir,
      runId: 'failed-run',
    })
    await assert.rejects(failed)

    const tail = (id: string) =>
      readJournal(join(stateDir, 'runs', id, 'journal.jsonl'))
        .slice(-3)
        .map(({ type, section, index, match }) => ({ type, section, index, match }))
    assert.deepEqual(tail(runId), [
      { type: 'unmatched-route', section: '*', index: 0, match: { model: 'haiku' } },
      { type: 'unmatched-route', section: 'implement', index: 1, match: { label: 'review:security' } },
      { type: 'run-end', section: undefined, index: undefined, match: undefined },
    ])
    assert.equal(
      readJournal(join(stateDir, 'runs', 'failed-run', 'journal.jsonl')).filter(
        (event) => event.type === 'unmatched-route',
      ).length,
      3,
    )
  })

  test('a run with no routes records no unmatched rules', async () => {
    const stateDir = makeTempDir()

    const { runId } = await executeRun(parseWorkflow(META + body, '/repo/wf.mjs'), {
      ...routed(backends(), {}, { routes: undefined }),
      cwd: makeTempDir(),
      stateDir,
    })

    assert.deepEqual(
      readJournal(join(stateDir, 'runs', runId, 'journal.jsonl')).map((event) => event.type),
      ['run-start', 'agent-start', 'agent-end', 'run-end'],
    )
  })
})
