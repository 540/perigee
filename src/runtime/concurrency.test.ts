import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { FakeBackend } from '../backends/fake-backend.ts'
import { RunDirectory, readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { hardCaps, inFlightLimits, parallelResults, pipelineItems } from './__cases__/concurrency.cases.ts'
import { runWorkflow } from './run-workflow.ts'

const META = "export const meta = { name: 'test', description: 'workflow de prueba' }\n"

const echo = () => new FakeBackend((request) => request.prompt)

const run = (body: string, backend: FakeBackend = echo(), maxConcurrency?: number) =>
  runWorkflow(parseWorkflow(META + body, '/repo/wf.mjs'), { backend, cwd: '/repo', maxConcurrency })

const thunkSource = (behaviour: string) =>
  behaviour === 'throws' ? "() => { throw new Error('boom') }" : `() => agent('${behaviour.slice('ok-'.length)}')`

const stageSource = (behaviour: string, n: number) =>
  behaviour === 'throws'
    ? "() => { throw new Error('boom') }"
    : n === 3
      ? "() => { stage3Called = true; return 'done' }"
      : '(prev) => prev'

describe('parallel()', () => {
  for (const c of parallelResults.cases) {
    test(`${c.id}: thunks ${c.thunk0}, ${c.thunk1}, ${c.thunk2} give ${c.result} ${c.rejects ? 'and reject' : 'without rejecting'}`, async () => {
      const outcome = run(
        `return JSON.stringify(await parallel([${[c.thunk0, c.thunk1, c.thunk2].map(thunkSource).join(', ')}]))`,
      )

      if (c.rejects) await assert.rejects(outcome)
      else assert.equal(await outcome, c.result)
    })
  }
})

describe('pipeline()', () => {
  for (const c of pipelineItems.cases) {
    test(`${c.id}: stages ${c.stage1}, ${c.stage2}, ${c.stage3} leave ${c.itemResult} and stage 3 called is ${c.stage3Called}`, async () => {
      const stages = [c.stage1, c.stage2, c.stage3].map((behaviour, i) => stageSource(behaviour, i + 1))

      const result = await run(
        `let stage3Called = false\nconst [item] = await pipeline(['x'], ${stages.join(', ')})\nreturn { item, stage3Called }`,
      )

      assert.equal(JSON.stringify(result), JSON.stringify({ item: c.itemResult, stage3Called: c.stage3Called }))
    })
  }

  test('lets an item reach stage 3 while another is still in stage 1', async () => {
    const finished: string[] = []
    const backend = new FakeBackend(async (request) => {
      await sleep(request.prompt === 'B-1' ? 300 : 10)
      finished.push(request.prompt)
      return request.prompt
    })

    await run(
      "await pipeline(['A', 'B'], (p, item) => agent(item + '-1'), (p, item) => agent(item + '-2'), (p, item) => agent(item + '-3'))",
      backend,
    )

    assert.ok(finished.indexOf('A-3') < finished.indexOf('B-1'), finished.join(' '))
  })

  test('hands each stage the previous result, the original item and its index', async () => {
    const result = await run(
      "const seen = []\nawait pipeline(['x', 'y'], (prev) => prev + '1', (prev, item, index) => { seen.push([prev, item, index]) })\nreturn JSON.stringify(seen)",
    )

    assert.ok(
      JSON.parse(String(result)).some((args: unknown[]) => JSON.stringify(args) === '["y1","y",1]'),
      String(result),
    )
  })
})

const loggedBy = async (body: string) => {
  const runDirectory = new RunDirectory(mkdtempSync(join(tmpdir(), 'perigeo-logs-')))
  await runWorkflow(parseWorkflow(META + body, '/repo/wf.mjs'), { backend: echo(), cwd: '/repo', runDirectory })
  return readJournal(join(runDirectory.path, 'journal.jsonl'))
    .filter((event) => event.type === 'log')
    .map((event) => event.message)
}

describe('failure logs', () => {
  test('parallel() logs the index and message of each thunk that throws', async () => {
    const messages = await loggedBy(
      "await parallel([() => agent('a'), () => { throw new Error('b') }, () => agent('c')])",
    )

    assert.deepEqual(messages, ['parallel[1] failed: b'])
  })

  test('parallel() logs a thrown string as is, a message property, and <non-string error> otherwise', async () => {
    const messages = await loggedBy(
      "await parallel([() => { throw 'raw' }, () => { throw { message: 'm' } }, () => { throw 42 }, () => { throw null }])",
    )

    assert.deepEqual(messages, [
      'parallel[0] failed: raw',
      'parallel[1] failed: m',
      'parallel[2] failed: <non-string error>',
      'parallel[3] failed: <non-string error>',
    ])
  })

  test('pipeline() logs the item index of each item whose stage throws, in item order', async () => {
    const messages = await loggedBy(
      "await pipeline(['x', 'y'], (_, item) => { if (item === 'y') throw new Error('one ' + item); return item }, async (_, item) => { await agent(item); throw new Error('two ' + item) })",
    )

    assert.deepEqual(messages, ['pipeline[0] failed: two x', 'pipeline[1] failed: one y'])
  })
})

describe('concurrency limits', () => {
  for (const c of inFlightLimits.cases) {
    test(`${c.id}: ${c.launched} agents with global limit ${c.globalLimit} and backend limit ${c.backendLimit} keep ${c.maxInFlight} in flight`, async () => {
      const backend = new FakeBackend(
        async (request) => {
          await sleep(5)
          return request.prompt
        },
        { maxConcurrency: c.backendLimit },
      )

      await run(
        `await parallel(Array.from({ length: ${c.launched} }, (_, i) => () => agent(\`p\${i}\`)))`,
        backend,
        c.globalLimit,
      )

      assert.equal(backend.maxInFlight, c.maxInFlight)
    })
  }

  test('does not launch queued agents until they get a slot', async () => {
    const gate = Promise.withResolvers<void>()
    const backend = new FakeBackend(() => gate.promise, { maxConcurrency: 6 })

    const outcome = run('await parallel(Array.from({ length: 20 }, () => () => agent("p")))', backend)
    await sleep(20)
    const launchedWhileQueued = backend.requests.length
    gate.resolve()
    await outcome

    assert.deepEqual([launchedWhileQueued, backend.requests.length], [6, 20])
  })
})

const capScript = (primitive: string, size: number) => {
  switch (primitive) {
    case 'agent-call-number':
      return `for (let i = 0; i < ${size}; i++) await agent('p')`
    case 'parallel':
      return `await parallel(Array.from({ length: ${size} }, () => () => 1))`
    default:
      return `await pipeline(Array.from({ length: ${size} }, () => 1), (x) => x)`
  }
}

describe('hard caps', () => {
  for (const c of hardCaps.cases) {
    test(`${c.id}: ${c.primitive} with ${c.size} ${c.throws ? 'throws' : 'runs'}`, async () => {
      const outcome = run(capScript(c.primitive, c.size))

      if (c.throws) await assert.rejects(outcome, /at most/)
      else await outcome
    })
  }
})
