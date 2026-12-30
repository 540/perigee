import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, test } from 'node:test'
import { makeTempDir } from '../../testing/fake-claude.ts'
import { codexTurn, FAKE_CODEX, type FakeCodexTurn, fakeCodex } from '../../testing/fake-codex.ts'
import { BackendError } from '../backend.ts'
import {
  CODEX_CLI_DEFAULTS,
  CodexCliBackend,
  FORMAT_ATTEMPTS,
  FORMAT_PROMPT,
  repairPrompt,
  SKILL_NOTE,
} from './codex-cli-backend.ts'

const SCHEMA = {
  type: 'object',
  properties: { verdict: { type: 'string' }, score: { type: 'number' } },
  required: ['verdict'],
}
const THREAD = '01a18816-21be-7bc3-8edc-bfc3ea1476d0'
const WORK = codexTurn(THREAD, 'I reviewed the change: it is fine, score 9.')

const rejectsWith = (outcome: Promise<unknown>, reason: string, message?: RegExp) =>
  assert.rejects(outcome, (error) => {
    assert.ok(error instanceof BackendError)
    assert.equal(error.reason, reason)
    if (message) assert.match(error.message, message)
    return true
  })

const instructionsOf = (argv: string[]) => {
  const setting = argv.find((arg) => arg.startsWith('developer_instructions='))
  return JSON.parse(setting?.slice('developer_instructions='.length) ?? 'null')
}

describe('CodexCliBackend', () => {
  const originalEnv = process.env
  let fake: ReturnType<typeof fakeCodex>

  const backend = (turns: FakeCodexTurn[], settings = {}) => {
    fake = fakeCodex(turns)
    process.env = fake.env
    return new CodexCliBackend({ ...CODEX_CLI_DEFAULTS, binary: FAKE_CODEX, ...settings })
  }

  afterEach(() => {
    process.env = originalEnv
  })

  test('runs one persistent exec turn with the prompt on stdin when the agent has no schema', async () => {
    const cwd = makeTempDir()

    const result = await backend([WORK]).run({ prompt: 'Review the change', cwd })

    const [call, ...rest] = fake.calls()
    assert.equal(rest.length, 0)
    assert.equal(call.argv[0], 'exec')
    assert.ok(!call.argv.includes('--ephemeral'))
    assert.ok(!call.argv.includes('--output-schema'))
    assert.equal(call.stdin, 'Review the change')
    assert.equal(call.cwd, cwd)
    assert.equal(call.runPid, String(process.pid))
    assert.equal(result.output, 'I reviewed the change: it is fine, score 9.')
  })

  test('tells every agent to use the Codex skill when its instructions name the Skill tool', async () => {
    await backend([WORK]).run({ prompt: 'uno', cwd: makeTempDir() })

    assert.equal(instructionsOf(fake.calls()[0].argv), SKILL_NOTE)
  })

  test('adds the agent definition after the skill note', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([WORK]).run({ prompt: 'uno', cwd, agentType: 'reviewer' })

    assert.equal(instructionsOf(fake.calls()[0].argv), `${SKILL_NOTE}\n\nReview with care.`)
  })

  test('asks for the language in every turn, before the agent definition', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([WORK, codexTurn(THREAD, '{"verdict":"ok"}')], { language: 'English' }).run({
      prompt: 'uno',
      cwd,
      agentType: 'reviewer',
      schema: SCHEMA,
    })

    const expected = `${SKILL_NOTE}\n\nWrite every answer in English.\n\nReview with care.`
    assert.deepEqual(
      fake.calls().map((call) => instructionsOf(call.argv)),
      [expected, expected],
    )
  })

  test('does the work without a schema and asks for the JSON in a resumed turn of the same thread', async () => {
    const result = await backend([WORK, codexTurn(THREAD, '{"verdict":"ok","score":9}')]).run({
      prompt: 'Review the change',
      cwd: makeTempDir(),
      schema: SCHEMA,
    })

    const [work, format] = fake.calls()
    assert.ok(!work.argv.includes('--output-schema'))
    assert.deepEqual(format.argv.slice(0, 2), ['exec', 'resume'])
    assert.ok(format.argv.includes('--output-schema'))
    assert.deepEqual(format.argv.slice(-2), [THREAD, '-'])
    assert.equal(format.stdin, FORMAT_PROMPT)
    assert.deepEqual(result.output, { verdict: 'ok', score: 9 })
  })

  test('reports the thread total of the last turn, since a resumed turn already counts the earlier ones', async () => {
    const work = codexTurn(
      THREAD,
      'Hecho.',
      { input_tokens: 30000, cached_input_tokens: 20000, cache_write_input_tokens: 0, output_tokens: 300 },
      ['command_execution', 'reasoning', 'command_execution', 'file_change'],
    )
    const format = codexTurn(
      THREAD,
      '{"verdict":"ok"}',
      { input_tokens: 70000, cached_input_tokens: 20000, cache_write_input_tokens: 500, output_tokens: 320 },
      ['command_execution'],
    )

    const result = await backend([work, format]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      schema: SCHEMA,
      model: 'gpt-6.1-sol',
    })

    const tokens = {
      inputTokens: 49500,
      outputTokens: 320,
      cacheReadTokens: 20000,
      cacheWriteTokens: 500,
      costUsd: null,
    }
    assert.deepEqual(result.usage, {
      ...tokens,
      turns: null,
      toolCalls: { command_execution: 3, file_change: 1 },
      models: { 'gpt-6.1-sol': tokens },
    })
  })

  test('passes a Claude model name such as haiku to -m as written, with no alias', async () => {
    await backend([WORK]).run({ prompt: 'uno', cwd: makeTempDir(), model: 'haiku' })

    const { argv } = fake.calls()[0]
    assert.equal(argv[argv.indexOf('-m') + 1], 'haiku')
  })

  test('reports no model when the agent runs on the default model of codex', async () => {
    const result = await backend([WORK]).run({ prompt: 'uno', cwd: makeTempDir() })

    assert.deepEqual(result.usage.models, {})
  })

  test('drops the nulls the strict schema adds for optional fields', async () => {
    const result = await backend([WORK, codexTurn(THREAD, '{"verdict":"ok","score":null}')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      schema: SCHEMA,
    })

    assert.deepEqual(result.output, { verdict: 'ok' })
  })

  test('sends the validation errors back when the JSON does not match the schema', async () => {
    const result = await backend([
      WORK,
      codexTurn(THREAD, '{"score":9}'),
      codexTurn(THREAD, '{"verdict":"ok","score":9}'),
    ]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA })

    const repair = fake.calls()[2]
    assert.equal(repair.stdin, repairPrompt("data must have required property 'verdict'"))
    assert.deepEqual(repair.argv.slice(-2), [THREAD, '-'])
    assert.deepEqual(result.output, { verdict: 'ok', score: 9 })
  })

  test('asks again when the answer is not JSON', async () => {
    const result = await backend([WORK, codexTurn(THREAD, 'Todo bien'), codexTurn(THREAD, '{"verdict":"ok"}')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      schema: SCHEMA,
    })

    assert.equal(fake.calls()[2].stdin, repairPrompt('the answer is not JSON'))
    assert.deepEqual(result.output, { verdict: 'ok' })
  })

  test('asks again when the formatting turn runs out of output tokens', async () => {
    const exhausted = {
      events: [
        { type: 'thread.started', thread_id: THREAD },
        { type: 'turn.failed', error: { message: 'Incomplete response returned, reason: max_output_tokens' } },
      ],
      exitCode: 1,
    }

    const result = await backend([WORK, exhausted, codexTurn(THREAD, '{"verdict":"ok"}')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      schema: SCHEMA,
    })

    assert.match(fake.calls()[2].stdin, /max_output_tokens/)
    assert.deepEqual(result.output, { verdict: 'ok' })
  })

  test('stops a formatting turn that runs longer than formatTimeoutSeconds and asks again', async () => {
    const slow = { ...codexTurn(THREAD, '{"verdict":"tarde"}'), delayMs: 5000 }

    const result = await backend([WORK, slow, codexTurn(THREAD, '{"verdict":"ok"}')], {
      formatTimeoutSeconds: 0.2,
    }).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA })

    assert.equal(fake.calls()[2].stdin, repairPrompt('the answer took longer than 0.2 s'))
    assert.deepEqual(result.output, { verdict: 'ok' })
  })

  test(`fails with schema-mismatch after ${FORMAT_ATTEMPTS} formatting turns without a valid answer`, async () => {
    await rejectsWith(
      backend([WORK, codexTurn(THREAD, '{"score":9}')]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA }),
      'schema-mismatch',
      /after 3 attempts: data must have required property 'verdict'/,
    )
    assert.equal(fake.calls().length, 1 + FORMAT_ATTEMPTS)
  })

  test('fails with usage-limit when a formatting turn reaches the usage limit', async () => {
    const limited = { events: [{ type: 'error', message: 'You have hit your usage limit' }], exitCode: 1 }

    await rejectsWith(
      backend([WORK, limited]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA }),
      'usage-limit',
    )
  })

  test('names a codex binary that does not exist binary-not-found', async () => {
    const error = await backend([], { binary: join(makeTempDir(), 'missing') })
      .run({ prompt: 'uno', cwd: makeTempDir() })
      .catch((caught: unknown) => caught)

    assert.ok(error instanceof BackendError)
    assert.deepEqual([error.reason, error.details.failureReason], ['spawn-failed', 'binary-not-found'])
  })

  test('fails a codex that exits before it reads a long prompt as error, with no crash', async () => {
    const error = await backend([], { binary: 'true' })
      .run({ prompt: 'x'.repeat(1 << 20), cwd: makeTempDir() })
      .catch((caught: unknown) => caught)

    assert.ok(error instanceof BackendError)
    assert.equal(error.reason, 'error')
  })

  test('fails without a formatting turn when the work turn fails', async () => {
    const failed = { events: [{ type: 'turn.failed', error: { message: 'stream disconnected' } }], exitCode: 1 }

    await rejectsWith(
      backend([failed]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA }),
      'error',
      /stream disconnected/,
    )
    assert.equal(fake.calls().length, 1)
  })

  test('a formatTimeoutSeconds above 2^31 - 1 ms does not stop a quick formatting turn', async () => {
    const quick = { ...codexTurn(THREAD, '{"verdict":"ok"}'), delayMs: 300 }

    const result = await backend([WORK, quick], { formatTimeoutSeconds: 3_000_000 }).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      schema: SCHEMA,
    })

    assert.equal(fake.calls().length, 2)
    assert.deepEqual(result.output, { verdict: 'ok' })
  })
})
