import assert from 'node:assert/strict'
import { afterEach, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { parseWorkflow } from '../../loader/load-workflow.ts'
import { runWorkflow } from '../../runtime/run-workflow.ts'
import { fakeClaude, makeTempDir } from '../../testing/fake-claude.ts'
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

const fixture = (name: string) => fileURLToPath(new URL(`../../../test/fixtures/claude-cli/${name}`, import.meta.url))

const OUTCOMES = {
  success: [{ FAKE_CLAUDE_FIXTURE: fixture('schema-success.jsonl') }],
  'schema-mismatch': [{ FAKE_CLAUDE_FIXTURE: fixture('schema-mismatch.jsonl') }],
  'process-error': [
    { FAKE_CLAUDE_FIXTURE: fixture('unknown-model.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' },
    { FAKE_CLAUDE_FIXTURE: fixture('interrupted.jsonl'), FAKE_CLAUDE_SIGNAL: 'SIGTERM' },
  ],
}

const SCHEMALESS_OUTCOMES = {
  success: [{ FAKE_CLAUDE_FIXTURE: fixture('text-listo.jsonl') }],
  'schema-mismatch': null,
  'process-error': OUTCOMES['process-error'],
}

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
    const fake = useFake({ FAKE_CLAUDE_FIXTURE: fixture('schema-success.jsonl') })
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

  test('hands the script schema to --json-schema unchanged', async () => {
    const argv = await argvFor({ schema: SCHEMA })

    assert.deepEqual(JSON.parse(argv[argv.indexOf('--json-schema') + 1]), SCHEMA)
  })

  test('returns null with schema-mismatch when the structured output fails ajv validation', async () => {
    const strictSchema = { ...SCHEMA, properties: { ok: { type: 'string' } } }
    useFake({ FAKE_CLAUDE_FIXTURE: fixture('schema-success.jsonl') })

    assert.equal(await runAgent({ schema: strictSchema }), null)
    await assert.rejects(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), schema: strictSchema }),
      (error) => error instanceof BackendError && error.reason === 'schema-mismatch',
    )
  })

  for (const c of agentResult.cases) {
    const scenarios = (c.hasSchema ? OUTCOMES : SCHEMALESS_OUTCOMES)[c.processOutcome]
    const skip = scenarios === null && 'sin esquema no hay validación: cualquier texto final es válido'
    test(`${c.id}: schema ${c.hasSchema} and ${c.processOutcome} returns ${c.returns}`, { skip }, async () => {
      const options = c.hasSchema ? { schema: SCHEMA } : {}
      const expected = c.hasSchema && c.returns !== null ? JSON.parse(c.returns) : c.returns
      for (const overrides of scenarios ?? []) {
        useFake(overrides)

        assert.deepEqual(await runAgent(options), expected)
        const outcome = new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), ...options })
        if (c.nullReason === null) await outcome
        else await assert.rejects(outcome, (error) => error instanceof BackendError && error.reason === c.nullReason)
      }
    })
  }
})
