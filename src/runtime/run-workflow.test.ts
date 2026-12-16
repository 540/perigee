import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FakeBackend } from '../backends/fake-backend.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { runWorkflow } from './run-workflow.ts'

const META = "export const meta = { name: 'test', description: 'workflow de prueba' }\n"

const run = (
  body: string,
  options: { backend?: FakeBackend; args?: unknown; cwd?: string; defaultModel?: string } = {},
) =>
  runWorkflow(parseWorkflow(META + body, '/repo/wf.mjs'), {
    backend: options.backend ?? new FakeBackend(() => 'pong'),
    cwd: options.cwd ?? '/repo',
    args: options.args,
    defaultModel: options.defaultModel,
  })

describe('runWorkflow', () => {
  test('returns what agent() answers when the script awaits it at top level', async () => {
    const backend = new FakeBackend((request) => (request.prompt === 'Responde exactamente: pong' ? 'pong' : 'otro'))

    const result = await run("return await agent('Responde exactamente: pong')", { backend })

    assert.equal(result, 'pong')
  })

  test('hands agent() requests to the backend with the run directory', async () => {
    const backend = new FakeBackend(() => 'ok')

    await run("await agent('primero', { model: 'haiku' })", { backend, cwd: '/target/repo' })

    assert.deepEqual(
      backend.requests.map(({ signal: _signal, ...request }) => request),
      [{ prompt: 'primero', model: 'haiku', cwd: '/target/repo' }],
    )
  })

  test('an empty agent model falls back to the default model of the run', async () => {
    const backend = new FakeBackend(() => 'ok')

    await run("await agent('primero', { model: '' })", { backend, defaultModel: 'haiku' })

    assert.equal(backend.requests[0]?.model, 'haiku')
  })

  test('an empty agent model stays empty when the run has no default model', async () => {
    const backend = new FakeBackend(() => 'ok')

    await run("await agent('primero', { model: '' })", { backend })

    assert.equal(backend.requests[0]?.model, '')
  })

  test('delivers args as an object', async () => {
    assert.equal(await run('return args.n * 2', { args: { n: 3 } }), 6)
  })

  test('keeps meta readable without running the script', () => {
    const workflow = parseWorkflow(`${META}throw new Error('never runs')`, '/repo/wf.mjs')

    assert.deepEqual(workflow.meta, { name: 'test', description: 'workflow de prueba' })
  })

  for (const name of ['process', 'require', 'fs']) {
    test(`hides ${name} from the script`, async () => {
      assert.equal(await run(`return typeof ${name}`), 'undefined')
    })
  }

  test('propagates what the script throws', async () => {
    await assert.rejects(run("throw new Error('boom')"), /boom/)
  })

  test('an agent timeout longer than 2^31 - 1 ms does not end a quick agent as timeout', async () => {
    const backend = new FakeBackend(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
      return 'ok'
    })

    const result = await runWorkflow(parseWorkflow(`${META}return await agent('uno')`, '/repo/wf.mjs'), {
      backend,
      cwd: '/repo',
      agentTimeoutMs: 2 ** 31,
    })

    assert.equal(result, 'ok')
  })
})
