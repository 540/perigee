import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FakeBackend } from '../backends/fake-backend.ts'
import { runWorkflow } from '../runtime/run-workflow.ts'
import { loadErrors } from './__cases__/load-errors.cases.ts'
import { parseWorkflow } from './load-workflow.ts'

const FILENAME = '/repo/wf.mjs'
const META = "export const meta = { name: 'wf', description: 'workflow de prueba' }\n"
const FIRST_AGENT = "await agent('primero')\n"

const SCRIPTS: Record<(typeof loadErrors.cases)[number]['scriptDefect'], string> = {
  'meta-missing': `${FIRST_AGENT}return 1`,
  'meta-missing-description': `export const meta = { name: 'wf' }\n${FIRST_AGENT}return 1`,
  'meta-not-literal': `const name = 'wf'\nexport const meta = { name, description: 'd' }\n${FIRST_AGENT}return 1`,
  'typescript-annotation': `${META}${FIRST_AGENT}const n: number = 1\nreturn n`,
  'runtime-perigeo': `export const meta = { name: 'wf', description: 'd', runtime: 'perigeo' }\n${FIRST_AGENT}return 1`,
  'date-now': `${META}${FIRST_AGENT}return Date.now()`,
  'math-random': `${META}${FIRST_AGENT}return Math.random()`,
  'new-date-without-args': `${META}${FIRST_AGENT}return new Date()`,
  'new-date-with-arg-2026-10-25': `${META}${FIRST_AGENT}return new Date('2026-10-25')`,
  'isolation-worktree': `${META}${FIRST_AGENT}return await agent('segundo', { isolation: 'worktree' })`,
  'nested-workflow-call': `${META}${FIRST_AGENT}return await workflow('otro')`,
  'valid-script': `${META}${FIRST_AGENT}return 1`,
}

const attempt = async (source: string, backend: FakeBackend) => {
  let workflow: ReturnType<typeof parseWorkflow>
  try {
    workflow = parseWorkflow(source, FILENAME)
  } catch (error) {
    return { failsAt: 'load', error: String(error) }
  }
  try {
    await runWorkflow(workflow, { backend, cwd: '/repo' })
  } catch (error) {
    return { failsAt: 'run', error: String(error) }
  }
  return { failsAt: 'none', error: null }
}

const ERRORS = await Promise.all(
  loadErrors.cases.map(async (c) => (await attempt(SCRIPTS[c.scriptDefect], new FakeBackend(() => 'ok'))).error ?? ''),
)

const reach = (fragment: string) => ERRORS.filter((error) => error.includes(fragment)).length

describe('script contract errors', () => {
  for (const c of loadErrors.cases) {
    test(`${c.id}: ${c.scriptDefect} fails at ${c.failsAt} after ${c.agentsLaunched} agents`, async () => {
      const backend = new FakeBackend(() => 'ok')

      const outcome = await attempt(SCRIPTS[c.scriptDefect], backend)

      assert.equal(outcome.failsAt, c.failsAt)
      assert.equal(backend.requests.length, c.agentsLaunched)
      if (c.errorContains === null) assert.equal(outcome.error, null)
      else {
        const error = outcome.error ?? ''
        assert.ok(error.includes(c.errorContains), error)
        for (const other of loadErrors.cases) {
          if (other === c || other.errorContains === null || !error.includes(other.errorContains)) continue
          assert.ok(
            reach(c.errorContains) < reach(other.errorContains),
            `'${other.errorContains}' singles out "${error}" as well as '${c.errorContains}'`,
          )
        }
      }
    })
  }

  test('meta is read from its own declarator when the export declares several', () => {
    const source = `export const first = 1, meta = { name: 'wf', description: 'd' }\n${FIRST_AGENT}return 1`

    assert.deepEqual(parseWorkflow(source, FILENAME).meta, { name: 'wf', description: 'd' })
  })

  for (const literal of ['null', '1', "'wf'", "['wf']"]) {
    test(`meta = ${literal} is refused as not an object literal`, () => {
      assert.throws(() => parseWorkflow(`export const meta = ${literal}\n${FIRST_AGENT}return 1`, FILENAME), {
        message: `${FILENAME}: meta must be an object literal`,
      })
    })
  }

  test('a syntax error names the file and the line of the defect', () => {
    assert.throws(() => parseWorkflow(SCRIPTS['typescript-annotation'], FILENAME), {
      name: 'SyntaxError',
      message: /^\/repo\/wf\.mjs:3:\d+: /,
    })
  })

  test('a phase() title missing from meta.phases is not a load error', () => {
    const source =
      "export const meta = { name: 'wf', description: 'd', phases: [{ title: 'Analyze' }] }\n" +
      "phase('Otra')\nawait agent('primero')\nreturn 1"

    assert.deepEqual(parseWorkflow(source, FILENAME).meta.phases, [{ title: 'Analyze' }])
  })

  test('Date() called as a function fails at run after 1 agent', async () => {
    const backend = new FakeBackend(() => 'ok')

    const outcome = await attempt(`${META}${FIRST_AGENT}return Date()`, backend)

    assert.equal(outcome.failsAt, 'run')
    assert.equal(backend.requests.length, 1)
    assert.match(
      outcome.error ?? '',
      /Date\(\) without new is not allowed in a workflow: it breaks deterministic resume/,
    )
  })

  test('new Date(0) and Date.UTC() keep working', async () => {
    const workflow = parseWorkflow(`${META}return new Date(0).getTime() + Date.UTC(2026, 9, 25)`, FILENAME)

    const result = await runWorkflow(workflow, { backend: new FakeBackend(() => 'ok'), cwd: '/repo' })

    assert.equal(result, Date.UTC(2026, 9, 25))
  })

  for (const defect of ['isolation-worktree', 'nested-workflow-call'] as const) {
    test(`${defect} says it is not supported in this version`, async () => {
      const outcome = await attempt(SCRIPTS[defect], new FakeBackend(() => 'ok'))

      assert.match(outcome.error ?? '', /not supported in this version/)
    })
  }
})
