import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeBackend } from '../backends/fake-backend.ts'
import { type JournalEvent, readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import type { RouteRule } from '../routes/routes.ts'
import { makeTempDir } from '../testing/fake-claude.ts'
import { executeRun, resumeRun } from './execute-run.ts'
import { type RunOptions, runWorkflow } from './run-workflow.ts'

const META = "export const meta = { name: 'implement', description: 'workflow de prueba' }\n"
const EXEC = { implement: [{ match: { label: 'test:*' }, exec: true as const }] }
const RULE = 'exec rule {"label":"test:*"}'

const sh = (block: string) => `Run this with Bash and give its output.\n\n\`\`\`sh\n${block}\n\`\`\`\n`

const model = () => new FakeBackend(() => 'model', { name: 'claude-cli', outputTokens: () => 10 })

const options = (backend: FakeBackend, sections: Record<string, RouteRule[]>, extra: Partial<RunOptions> = {}) => ({
  backend,
  defaultModel: 'sonnet',
  backends: { 'claude-cli': { backend, defaultModel: 'sonnet' } },
  routes: { path: '/repo/.perigeo/routes.json', sections },
  ...extra,
})

const journaled = async (body: string, args: unknown, extra: Partial<RunOptions> = {}, sections = EXEC) => {
  const backend = model()
  const stateDir = makeTempDir()
  const cwd = makeTempDir()
  const { runId, result } = await executeRun(parseWorkflow(META + body, join(cwd, 'wf.mjs')), {
    ...options(backend, sections, extra),
    cwd,
    args,
    stateDir,
  })
  const events = readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))
  return { backend, result: plain(result), events, ends: ends(events) }
}

const plain = (value: unknown) => JSON.parse(JSON.stringify(value))

const ends = (events: JournalEvent[]) => events.filter((event) => event.type === 'agent-end')

const failure = ({ output, reason, error }: JournalEvent) => ({ output, reason, error })

describe('an exec rule', () => {
  test('runs the sh block of the prompt with no model and the agent gives its stdout', async () => {
    const { backend, result, events } = await journaled(
      "return [await agent(args.test, { label: 'test:unit', model: 'opus' }), await agent('resume')]",
      { test: sh('echo 3 passed') },
    )

    assert.deepEqual(result, ['3 passed', 'model'])
    assert.deepEqual(
      backend.requests.map((request) => request.prompt),
      ['resume'],
    )
    const agents = events
      .filter((event) => event.type.startsWith('agent-'))
      .map(({ type, label, backend, output, outputTokens }) => ({ type, label, backend, output, outputTokens }))
    assert.deepEqual(agents.slice(0, 2), [
      { type: 'agent-start', label: 'test:unit', backend: 'exec', output: undefined, outputTokens: undefined },
      { type: 'agent-end', label: 'test:unit', backend: 'exec', output: '3 passed', outputTokens: 0 },
    ])
    assert.equal(ends(events)[0].inputTokens, 0)
    assert.equal(ends(events)[0].costUsd, 0)
    assert.equal(agents[2].backend, 'claude-cli')
  })

  test('with no sh block in the prompt the agent fails, returns null and the error names the rule', async () => {
    const { result, ends } = await journaled("return await agent('Run npm test.', { label: 'test:unit' })", null)

    assert.equal(result, null)
    assert.deepEqual(failure(ends[0]), {
      output: null,
      reason: 'error',
      error: `${RULE}: the prompt has no fenced sh or bash block`,
    })
  })

  test('a non-zero exit is a failed agent with the exit code and the stderr in error', async () => {
    const { result, ends } = await journaled(
      "return await agent(args, { label: 'test:unit' })",
      sh('echo boom >&2; exit 2'),
    )

    assert.equal(result, null)
    assert.deepEqual(failure(ends[0]), {
      output: null,
      reason: 'error',
      error: `${RULE}: the sh block exited with code 2: boom`,
    })
  })

  test('with a schema the agent gives the parsed JSON, and output that fails the schema is a failed agent', async () => {
    const schema = { type: 'object', properties: { passed: { type: 'integer' } }, required: ['passed'] }

    const { result, ends } = await journaled(
      "return [await agent(args.good, { label: 'test:a', schema: args.schema }), await agent(args.bad, { label: 'test:b', schema: args.schema })]",
      { good: sh('echo \'{"passed":3}\''), bad: sh('echo \'{"passed":"x"}\''), schema },
    )

    assert.deepEqual(result, [{ passed: 3 }, null])
    assert.equal(ends[1].reason, 'schema-mismatch')
  })

  test('the agent timeout kills the block and fails the agent', async () => {
    const started = Date.now()

    const { result, ends } = await journaled("return await agent(args, { label: 'test:slow' })", sh('sleep 30'), {
      agentTimeoutMs: 100,
    })

    assert.equal(result, null)
    assert.equal(ends[0].reason, 'timeout')
    assert.ok(Date.now() - started < 10_000)
  })

  test('the stop of the run kills the block and cancels the agent', async () => {
    const controller = new AbortController()
    const running = journaled("return await agent(args, { label: 'test:slow' })", sh('sleep 30'), {
      signal: controller.signal,
    })
    await sleep(200)

    controller.abort()
    const { result, ends } = await running

    assert.equal(result, null)
    assert.equal(ends[0].reason, 'cancelled')
  })

  test('consumes none of the budget and runs also when the budget is spent', async () => {
    const backend = model()

    const result = await runWorkflow(
      parseWorkflow(
        `${META}await agent('model')\nconst spent = budget.spent()\nreturn [spent, await agent(args, { label: 'test:unit' }), budget.spent()]`,
        '/repo/wf.mjs',
      ),
      { ...options(backend, EXEC, { budget: 10 }), cwd: makeTempDir(), args: sh('echo ok') },
    )

    assert.deepEqual(plain(result), [10, 'ok', 10])
  })

  test('takes a slot of the run limit, so that no model agent runs beside it with a limit of one', async () => {
    const cwd = makeTempDir()
    const marker = join(cwd, 'exec-running')
    let overlapped = false
    const backend = new FakeBackend(async () => {
      for (let check = 0; check < 5; check++) {
        overlapped ||= existsSync(marker)
        await sleep(20)
      }
      return 'model'
    })

    await runWorkflow(
      parseWorkflow(
        `${META}await parallel([() => agent(args, { label: 'test:unit' }), () => agent('model')])`,
        '/repo/wf.mjs',
      ),
      { ...options(backend, EXEC, { maxConcurrency: 1 }), cwd, args: sh(`: > "${marker}"; sleep 0.2; rm "${marker}"`) },
    )

    assert.equal(backend.requests.length, 1)
    assert.equal(overlapped, false)
  })

  test('takes no slot of a backend, so that it runs while the default backend is full', async () => {
    const cwd = makeTempDir()
    const marker = join(cwd, 'exec-done')
    const backend = new FakeBackend(
      async () => {
        for (let check = 0; check < 100 && !existsSync(marker); check++) await sleep(20)
        return existsSync(marker) ? 'saw exec' : 'no exec'
      },
      { maxConcurrency: 1 },
    )

    const result = await runWorkflow(
      parseWorkflow(
        `${META}return await parallel([() => agent('model'), () => agent(args, { label: 'test:unit' })])`,
        '/repo/wf.mjs',
      ),
      { ...options(backend, EXEC, { maxConcurrency: 2 }), cwd, args: sh(`: > "${marker}"; echo ok`) },
    )

    assert.deepEqual(plain(result), ['saw exec', 'ok'])
  })

  test('counts toward the agent limit', async () => {
    const run = runWorkflow(
      parseWorkflow(
        `${META}await agent(args, { label: 'test:a' })\nawait agent(args, { label: 'test:b' })`,
        '/repo/wf.mjs',
      ),
      { ...options(model(), EXEC, { maxAgents: 1 }), cwd: makeTempDir(), args: sh('echo ok') },
    )

    await assert.rejects(run, { message: 'a run can launch at most 1 agents' })
  })

  test('that matched no agent is reported like any other rule', async () => {
    const warnings: string[] = []

    const { events } = await journaled("return await agent('resume')", null, {
      warn: (message) => warnings.push(message),
    })

    assert.deepEqual(
      events
        .filter((event) => event.type === 'unmatched-route')
        .map(({ section, index, match }) => ({ section, index, match })),
      [{ section: 'implement', index: 0, match: { label: 'test:*' } }],
    )
    assert.deepEqual(warnings, ['route implement[0] {"label":"test:*"} matched no agent'])
  })
})

describe('an exec rule across a run and its resume', () => {
  const start = async (sections: Record<string, RouteRule[]>) => {
    const cwd = makeTempDir()
    const stateDir = makeTempDir()
    const counter = join(cwd, 'runs.log')
    const prompt = sh(`echo run >> "${counter}"; wc -l < "${counter}" | tr -d ' '`)
    const workflow = parseWorkflow(
      `${META}return await agent(${JSON.stringify(prompt)}, { label: 'test:unit' })`,
      join(cwd, 'wf.mjs'),
    )
    const first = await executeRun(workflow, { ...options(model(), sections), cwd, stateDir })
    return async (resumed: Record<string, RouteRule[]>) => {
      const backend = model()
      const { result } = await resumeRun(first.runId, { ...options(backend, resumed), stateDir, warn: () => {} })
      return { result, modelCalls: backend.requests.length }
    }
  }

  test('the same exec rule reuses the cached result of the block', async () => {
    const resumeWith = await start(EXEC)

    assert.deepEqual(await resumeWith(EXEC), { result: '1', modelCalls: 0 })
  })

  test('the addition of an exec rule runs the block in place of the cached model result', async () => {
    const resumeWith = await start({})

    assert.deepEqual(await resumeWith(EXEC), { result: '1', modelCalls: 0 })
  })

  test('the removal of an exec rule runs the model in place of the cached block result', async () => {
    const resumeWith = await start(EXEC)

    assert.deepEqual(await resumeWith({}), { result: 'model', modelCalls: 1 })
  })
})
