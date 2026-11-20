import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import { parseWorkflow } from '../../loader/load-workflow.ts'
import { runWorkflow } from '../../runtime/run-workflow.ts'
import { claudeFixture, fakeClaude, makeTempDir, recordedEvents } from '../../testing/fake-claude.ts'
import { BackendError } from '../backend.ts'
import { agentResult, fixedFlags, optionFlags } from './__cases__/agent-flags.cases.ts'
import { ClaudeCliBackend } from './claude-cli-backend.ts'

const META = "export const meta = { name: 'wf', description: 'workflow de prueba' }\n"
const SCHEMA = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
}

type Scenarios = Record<(typeof agentResult.cases)[number]['processOutcome'], Record<string, string>[]>

const OUTCOMES: Scenarios = {
  success: [{ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') }],
  'schema-mismatch': [{ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-mismatch.jsonl') }],
  'process-error': [
    { FAKE_CLAUDE_FIXTURE: claudeFixture('unknown-model.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' },
    { FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_SIGNAL: 'SIGTERM' },
  ],
}

const SCHEMALESS_OUTCOMES: Scenarios = {
  success: [{ FAKE_CLAUDE_FIXTURE: claudeFixture('text-listo.jsonl') }],
  'schema-mismatch': OUTCOMES['schema-mismatch'],
  'process-error': OUTCOMES['process-error'],
}

const finalTextOf = (name: string) => recordedEvents(name).find((event) => event.type === 'result').result

const containsSequence = (argv: string[], flag: string) => {
  const parts = flag.split(' ')
  return argv.some((_, start) => parts.every((part, offset) => argv[start + offset] === part))
}

describe('agent() over claude -p', () => {
  const originalEnv = process.env

  const useFake = (overrides: Record<string, string> = {}) => {
    const fake = fakeClaude(overrides)
    process.env = fake.env
    return fake
  }

  const runAgent = (options: Record<string, unknown> = {}) =>
    runWorkflow(parseWorkflow(`${META}return await agent('hola', ${JSON.stringify(options)})`, '/repo/wf.mjs'), {
      backend: new ClaudeCliBackend(),
      cwd: makeTempDir(),
    })

  const argvFor = async (options: Record<string, unknown> = {}) => {
    const fake = useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') })
    await runAgent(options)
    const [call] = fake.calls()
    return call.argv
  }

  afterEach(() => {
    process.env = originalEnv
  })

  for (const c of optionFlags.cases) {
    test(`${c.id}: ${c.option} ${c.value} adds ${c.flag ?? 'no argument'}`, async () => {
      const argv = await argvFor({ [c.option]: c.option === 'schema' ? SCHEMA : c.value })

      if (c.flag === null) assert.deepEqual(argv, await argvFor())
      else assert.ok(containsSequence(argv, c.flag), `${argv.join(' ')} lacks ${c.flag}`)
    })
  }

  for (const c of fixedFlags.cases) {
    test(`${c.id}: every invocation carries ${c.flag}`, async () => {
      const argvs = [await argvFor(), await argvFor({ schema: SCHEMA, model: 'opus', effort: 'low', agentType: 'x' })]

      for (const argv of argvs) assert.ok(containsSequence(argv, c.flag), `${argv.join(' ')} lacks ${c.flag}`)
    })
  }

  test('never adds --append-system-prompt', async () => {
    const argvs = [await argvFor(), await argvFor({ schema: SCHEMA, model: 'opus', effort: 'low', agentType: 'x' })]

    for (const argv of argvs) assert.ok(!argv.includes('--append-system-prompt'))
  })

  test('an empty model falls back to the run default model', async () => {
    const fake = useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') })
    await runWorkflow(parseWorkflow(`${META}return await agent('hola', { model: '' })`, '/repo/wf.mjs'), {
      backend: new ClaudeCliBackend(),
      cwd: makeTempDir(),
      defaultModel: 'haiku',
    })
    const [call] = fake.calls()

    assert.ok(containsSequence(call.argv, '--model haiku'), `${call.argv.join(' ')} lacks --model haiku`)
  })

  test('hands the script schema to --json-schema unchanged', async () => {
    const argv = await argvFor({ schema: SCHEMA })

    assert.deepEqual(JSON.parse(argv[argv.indexOf('--json-schema') + 1]), SCHEMA)
  })

  test('returns null with schema-mismatch when the structured output fails ajv validation', async () => {
    const strictSchema = { ...SCHEMA, properties: { ok: { type: 'string' } } }
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') })

    assert.equal(await runAgent({ schema: strictSchema }), null)
    await assert.rejects(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), schema: strictSchema }),
      (error) => error instanceof BackendError && error.reason === 'schema-mismatch',
    )
  })

  test('returns the object without warnings when the schema uses a format ajv does not know', async (t) => {
    const schema = { ...SCHEMA, properties: { ...SCHEMA.properties, link: { type: 'string', format: 'uri' } } }
    const warn = t.mock.method(console, 'warn', () => {})
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') })

    assert.deepEqual(await runAgent({ schema }), { ok: true })
    assert.equal(warn.mock.callCount(), 0)
  })

  test('returns the object when the schema uses a keyword ajv does not know', async () => {
    const schema = { ...SCHEMA, properties: { ok: { type: 'boolean', 'x-hint': 'si todo fue bien' } } }
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl') })

    assert.deepEqual(await runAgent({ schema }), { ok: true })
  })

  for (const c of agentResult.cases) {
    const scenarios = (c.hasSchema ? OUTCOMES : SCHEMALESS_OUTCOMES)[c.processOutcome]
    if (!c.hasSchema && c.processOutcome === 'schema-mismatch') {
      test(`${c.id}: without schema the text of a schema-mismatch run passes through, so the row is not applicable`, async () => {
        useFake(scenarios[0])

        assert.equal(await runAgent(), finalTextOf('schema-mismatch.jsonl'))
        await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })
        assert.deepEqual([c.returns, c.nullReason], ['not-applicable', 'not-applicable'])
      })
      continue
    }
    test(`${c.id}: schema ${c.hasSchema} and ${c.processOutcome} returns ${c.returns}`, async () => {
      const options = c.hasSchema ? { schema: SCHEMA } : {}
      const expected = c.hasSchema && c.returns !== null ? JSON.parse(c.returns) : c.returns
      for (const overrides of scenarios) {
        useFake(overrides)

        assert.deepEqual(await runAgent(options), expected)
        const outcome = new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), ...options })
        if (c.nullReason === null) await outcome
        else await assert.rejects(outcome, (error) => error instanceof BackendError && error.reason === c.nullReason)
      }
    })
  }
})
