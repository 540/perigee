import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, test } from 'node:test'
import { makeTempDir } from '../../testing/fake-claude.ts'
import {
  FAKE_OPENCODE,
  type FakeOpencodeTurn,
  fakeOpencode,
  opencodeTurn,
  recordedTurn,
} from '../../testing/fake-opencode.ts'
import { BackendError } from '../backend.ts'
import {
  CONTINUE_PROMPT,
  extractJson,
  FORMAT_ATTEMPTS,
  OPENCODE_CLI_DEFAULTS,
  OpencodeCliBackend,
  RATE_LIMIT_ATTEMPTS,
  repairPrompt,
  SKILL_NOTE,
  STAY_IN_REPO,
  schemaInstruction,
} from './opencode-cli-backend.ts'

const SCHEMA = {
  type: 'object',
  properties: { ok: { type: 'boolean' }, files: { type: 'array', items: { type: 'string' } } },
  required: ['ok', 'files'],
  additionalProperties: false,
}
const SESSION = 'ses_e2bcbba57ffeBwnZz1PXMNRE8V'

const rejectsWith = (outcome: Promise<unknown>, reason: string, message?: RegExp) =>
  assert.rejects(outcome, (error) => {
    assert.ok(error instanceof BackendError)
    assert.equal(error.reason, reason)
    if (message) assert.match(error.message, message)
    return true
  })

const argAfter = (argv: string[], flag: string) => argv[argv.indexOf(flag) + 1]

describe('OpencodeCliBackend', () => {
  const originalEnv = process.env
  let fake: ReturnType<typeof fakeOpencode>

  const backend = (turns: FakeOpencodeTurn[], settings = {}) => {
    fake = fakeOpencode(turns)
    process.env = fake.env
    return new OpencodeCliBackend({ ...OPENCODE_CLI_DEFAULTS, binary: FAKE_OPENCODE, ...settings })
  }

  afterEach(() => {
    process.env = originalEnv
  })

  test('runs one opencode run in the repo with the prompt on stdin and returns the recorded final text', async () => {
    const cwd = makeTempDir()

    const result = await backend([recordedTurn('text')]).run({ prompt: 'Responde listo', cwd })

    const [call, ...rest] = fake.calls()
    assert.equal(rest.length, 0)
    assert.deepEqual(call.argv, ['run', '--standalone', '--archived', '--format', 'json'])
    assert.equal(call.stdin, `${SKILL_NOTE}\n\nResponde listo`)
    assert.equal(call.cwd, cwd)
    assert.equal(call.pwd, cwd)
    assert.equal(call.runPid, String(process.pid))
    assert.deepEqual(JSON.parse(String(call.config)), { permissions: [STAY_IN_REPO] })
    assert.equal(result.output, 'listo')
    assert.deepEqual(result.usage, {
      inputTokens: 8874,
      outputTokens: 3,
      cacheReadTokens: 256,
      cacheWriteTokens: 0,
      costUsd: 0,
      turns: 1,
      toolCalls: {},
      models: {},
    })
  })

  test('returns the last text of a recorded run with tool calls and adds the tokens of every step', async () => {
    const result = await backend([recordedTurn('tools')]).run({ prompt: 'uno', cwd: makeTempDir() })

    assert.equal(result.output, 'hecho')
    assert.deepEqual(result.usage, {
      inputTokens: 5299,
      outputTokens: 119,
      cacheReadTokens: 22400,
      cacheWriteTokens: 0,
      costUsd: 0,
      turns: 3,
      toolCalls: { read: 1, write: 1 },
      models: {},
    })
  })

  test('counts the reasoning as output and keeps the cache and the cost of each step apart', async () => {
    const tokens = { input: 100, output: 20, reasoning: 5, cache: { read: 4000, write: 300 } }
    const result = await backend([opencodeTurn(SESSION, 'hecho', tokens, 0.25)]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      model: 'helmcode/glm5.3-flash',
    })

    const total = { inputTokens: 100, outputTokens: 25, cacheReadTokens: 4000, cacheWriteTokens: 300, costUsd: 0.25 }
    assert.deepEqual(result.usage, {
      ...total,
      turns: 1,
      toolCalls: {},
      models: { 'helmcode/glm5.3-flash': total },
    })
  })

  test('passes the model as written and joins the effort as its variant', async () => {
    const result = await backend([recordedTurn('text')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      model: 'helmcode/glm5.3-flash',
      effort: 'medium',
    })

    const { argv } = fake.calls()[0]
    assert.equal(argAfter(argv, '--model'), 'helmcode/glm5.3-flash#medium')
    assert.ok(!argv.includes('--auto'))
    assert.deepEqual(Object.keys(result.usage.models), ['helmcode/glm5.3-flash'])
  })

  for (const [effort, variant] of [
    ['xhigh', 'high'],
    ['max', 'high'],
    ['turbo', 'turbo'],
  ]) {
    test(`maps the effort ${effort} to the variant ${variant}`, async () => {
      await backend([recordedTurn('text')]).run({
        prompt: 'uno',
        cwd: makeTempDir(),
        model: 'helmcode/deepseek-v4-flash',
        effort,
      })

      assert.equal(argAfter(fake.calls()[0].argv, '--model'), `helmcode/deepseek-v4-flash#${variant}`)
    })
  }

  test('drops the effort when there is no model to attach it to', async () => {
    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd: makeTempDir(), effort: 'high' })

    assert.ok(!fake.calls()[0].argv.includes('--model'))
  })

  test('gives the agent the CLAUDE.md files that opencode 2 no longer reads by itself', async () => {
    const cwd = makeTempDir()
    writeFileSync(join(cwd, 'CLAUDE.md'), '# Reglas\n')
    mkdirSync(join(cwd, '.claude'))
    writeFileSync(join(cwd, '.claude', 'CLAUDE.md'), '# More rules\n')

    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd })

    assert.deepEqual(JSON.parse(String(fake.calls()[0].config)).instructions, [
      'CLAUDE.md',
      join('.claude', 'CLAUDE.md'),
    ])
  })

  test('passes a Claude model name such as haiku as written, with no alias', async () => {
    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd: makeTempDir(), model: 'haiku' })

    assert.equal(argAfter(fake.calls()[0].argv, '--model'), 'haiku')
  })

  test('approves every permission only when autoApprove is set', async () => {
    await backend([recordedTurn('text')], { autoApprove: true }).run({ prompt: 'uno', cwd: makeTempDir() })

    assert.ok(fake.calls()[0].argv.includes('--auto'))
  })

  test('defines the agent type as a primary opencode agent for this process only', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd, agentType: 'reviewer' })

    const call = fake.calls()[0]
    assert.equal(argAfter(call.argv, '--agent'), 'perigee-reviewer')
    assert.equal(call.stdin, 'uno')
    const config = JSON.parse(String(call.config))
    assert.deepEqual(config.permissions, [STAY_IN_REPO])
    assert.deepEqual(config.agents, { 'perigee-reviewer': { mode: 'primary' } })
  })

  test("adds the agent definition to opencode's own system prompt instead of replacing it", async () => {
    const cwd = makeTempDir()
    writeFileSync(join(cwd, 'CLAUDE.md'), '# Reglas\n')
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd, agentType: 'reviewer' })

    const call = fake.calls()[0]
    const [claudeMd, definition] = JSON.parse(String(call.config)).instructions
    assert.equal(claudeMd, 'CLAUDE.md')
    assert.equal(call.instructionFiles[definition], `${SKILL_NOTE}\n\nReview with care.`)
    assert.ok(!existsSync(definition))
  })

  test('asks for the language in an instructions file, not in the prompt, when there is no agent type', async () => {
    await backend([recordedTurn('text')], { language: 'English' }).run({ prompt: 'uno', cwd: makeTempDir() })

    const call = fake.calls()[0]
    const [file, ...rest] = JSON.parse(String(call.config)).instructions
    assert.deepEqual(rest, [])
    assert.equal(call.instructionFiles[file], 'Write every answer in English.')
    assert.equal(call.stdin, `${SKILL_NOTE}\n\nuno`)
    assert.ok(!existsSync(file))
  })

  test('asks for the language before the agent definition', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([recordedTurn('text')], { language: 'English' }).run({ prompt: 'uno', cwd, agentType: 'reviewer' })

    const call = fake.calls()[0]
    const [file] = JSON.parse(String(call.config)).instructions
    assert.equal(call.instructionFiles[file], `${SKILL_NOTE}\n\nWrite every answer in English.\n\nReview with care.`)
  })

  test('removes the agent definition file when the run of an agent type fails', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await rejectsWith(
      backend([recordedTurn('invalid-key', 1)]).run({ prompt: 'uno', cwd, agentType: 'reviewer' }),
      'spawn-failed',
    )

    const [definition] = JSON.parse(String(fake.calls()[0].config)).instructions
    assert.equal(fake.calls()[0].instructionFiles[definition], `${SKILL_NOTE}\n\nReview with care.`)
    assert.ok(!existsSync(definition))
  })

  test('fails before running when the agent type has no definition', async () => {
    await rejectsWith(
      backend([recordedTurn('text')]).run({ prompt: 'uno', cwd: makeTempDir(), agentType: 'ghost' }),
      'error',
      /no agent definition found for ghost/,
    )
  })

  test('asks for the JSON in the work prompt and returns the recorded object once it matches the schema', async () => {
    const result = await backend([recordedTurn('schema')]).run({ prompt: 'Lista', cwd: makeTempDir(), schema: SCHEMA })

    const [call, ...rest] = fake.calls()
    assert.equal(rest.length, 0)
    assert.equal(call.stdin, `${SKILL_NOTE}\n\nLista\n\n${schemaInstruction(SCHEMA)}`)
    assert.deepEqual(result.output, { ok: true, files: ['input.txt', 'output.txt'] })
  })

  test('sends the validation errors back in the same session and adds the tokens of the repair', async () => {
    const result = await backend([
      opencodeTurn(SESSION, '{"ok":true}'),
      opencodeTurn(SESSION, '{"ok":true,"files":[]}'),
    ]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA })

    const repair = fake.calls()[1]
    assert.equal(argAfter(repair.argv, '--session'), SESSION)
    assert.equal(repair.stdin, repairPrompt("data must have required property 'files'", SCHEMA))
    assert.deepEqual(result.output, { ok: true, files: [] })
    assert.deepEqual(result.usage, {
      inputTokens: 20,
      outputTokens: 4,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      turns: 2,
      toolCalls: {},
      models: {},
    })
  })

  test(`gives up as schema-mismatch after ${FORMAT_ATTEMPTS} answers that are not JSON`, async () => {
    await rejectsWith(
      backend([opencodeTurn(SESSION, 'Done, that is all.')]).run({ prompt: 'uno', cwd: makeTempDir(), schema: SCHEMA }),
      'schema-mismatch',
      /after 3 attempts: the answer is not JSON/,
    )
    assert.equal(fake.calls().length, FORMAT_ATTEMPTS)
  })

  test('classifies a recorded invalid key as spawn-failed, so the run aborts', async () => {
    await rejectsWith(
      backend([recordedTurn('invalid-key', 1)]).run({ prompt: 'uno', cwd: makeTempDir() }),
      'spawn-failed',
      /HTTP 401: Invalid API key/,
    )
  })

  test('classifies a recorded model outside the plan as an error and keeps the output', async () => {
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'a.jsonl')

    await rejectsWith(
      backend([recordedTurn('model-unavailable', 1)]).run({ prompt: 'uno', cwd: makeTempDir(), unclassifiedPath }),
      'error',
      /Model unavailable: helmcode\/glm5.3/,
    )
    assert.match(readFileSync(unclassifiedPath, 'utf8'), /provider.no-route/)
  })

  const limited = (message: string, before: object[] = [], body = '') => ({
    events: [
      ...before,
      {
        type: 'error',
        sessionID: SESSION,
        error: {
          type: 'provider.rate-limit',
          message,
          status: 429,
          response: { body, headers: { 'retry-after': '0' } },
        },
      },
    ],
    exitCode: 1,
  })

  test('retries the recorded concurrency 429 after the retry-after and returns the next answer', async () => {
    const result = await backend([recordedTurn('concurrency-limit.synthetic', 1), opencodeTurn(SESSION, 'hecho')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
    })

    const [first, retry] = fake.calls()
    assert.equal(result.output, 'hecho')
    assert.deepEqual(retry.argv, first.argv)
    assert.equal(retry.stdin, first.stdin)
  })

  test('continues the same session when the 429 came after a finished step', async () => {
    const step = {
      type: 'step_finish',
      sessionID: SESSION,
      part: { type: 'step-finish', tokens: { input: 1, output: 1 } },
    }

    await backend([limited('max 5 simultaneous requests', [step]), opencodeTurn(SESSION, 'hecho')]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
    })

    const retry = fake.calls()[1]
    assert.equal(argAfter(retry.argv, '--session'), SESSION)
    assert.equal(retry.stdin, CONTINUE_PROMPT)
  })

  test(`gives up as error after ${RATE_LIMIT_ATTEMPTS} limited attempts`, async () => {
    await rejectsWith(
      backend([limited('max 5 simultaneous requests')]).run({ prompt: 'uno', cwd: makeTempDir() }),
      'error',
      /still limited after 6 attempts/,
    )
    assert.equal(fake.calls().length, RATE_LIMIT_ATTEMPTS)
  })

  test('classifies a 429 for exhausted credit as usage-limit without retrying', async () => {
    await rejectsWith(
      backend([limited('Payment required', [], '{"error":{"message":"Your organisation has no credit balance"}}')]).run(
        {
          prompt: 'uno',
          cwd: makeTempDir(),
        },
      ),
      'usage-limit',
      /HTTP 429/,
    )
    assert.equal(fake.calls().length, 1)
  })

  test('fails as spawn-failed when the binary does not exist', async () => {
    await rejectsWith(
      backend([recordedTurn('text')], { binary: join(makeTempDir(), 'missing') }).run({
        prompt: 'uno',
        cwd: makeTempDir(),
      }),
      'spawn-failed',
    )
  })

  test('fails an opencode that exits before it reads a long prompt as error, with no crash', async () => {
    await rejectsWith(backend([], { binary: 'true' }).run({ prompt: 'x'.repeat(1 << 20), cwd: makeTempDir() }), 'error')
  })

  const failureReasonOf = (outcome: Promise<unknown>) =>
    outcome.then(
      () => undefined,
      (error: BackendError) => error.details.failureReason,
    )

  test('names a missing binary, an invalid key, an HTTP error and a limit it gave up on by their reasons', async () => {
    const serverError = {
      events: [{ type: 'error', sessionID: SESSION, error: { type: 'provider.error', message: 'boom', status: 500 } }],
      exitCode: 1,
    }
    const cwd = makeTempDir()
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'a.jsonl')
    const reasons = [
      await failureReasonOf(
        backend([recordedTurn('text')], { binary: join(makeTempDir(), 'missing') }).run({ prompt: 'uno', cwd }),
      ),
      await failureReasonOf(backend([recordedTurn('invalid-key', 1)]).run({ prompt: 'uno', cwd })),
      await failureReasonOf(backend([serverError]).run({ prompt: 'uno', cwd, unclassifiedPath })),
      await failureReasonOf(backend([limited('max 5 simultaneous requests')]).run({ prompt: 'uno', cwd })),
      await failureReasonOf(backend([recordedTurn('model-unavailable', 1)]).run({ prompt: 'uno', cwd })),
    ]

    assert.deepEqual(reasons, ['binary-not-found', 'not-authenticated', 'api-error', 'api-error', 'unclassified'])
    assert.match(readFileSync(unclassifiedPath, 'utf8'), /provider\.error/)
  })

  test('kills the process and rejects with the abort reason when the agent is cancelled', async () => {
    const controller = new AbortController()
    const outcome = backend([{ ...opencodeTurn(SESSION, 'tarde'), delayMs: 5000 }]).run({
      prompt: 'uno',
      cwd: makeTempDir(),
      signal: controller.signal,
    })
    setTimeout(() => controller.abort(new BackendError('cancelled', 'stopped')), 200)

    await rejectsWith(outcome, 'cancelled')
  })
})

describe('extractJson', () => {
  for (const [name, text] of [
    ['bare', '{"a":1}'],
    ['fenced', 'Here it is:\n```json\n{"a":1}\n```'],
    ['inside a sentence', 'El resultado es {"a":1}.'],
  ]) {
    test(`reads the object of a ${name} answer`, () => {
      assert.deepEqual(extractJson(text), { ok: true, value: { a: 1 } })
    })
  }

  test('keeps a code fence that is inside a string of the JSON', () => {
    const value = { body: 'Before\n```ts\nreturn { b: 2 }\n```\nAfter' }

    assert.deepEqual(extractJson(JSON.stringify(value)), { ok: true, value })
    assert.deepEqual(extractJson(`Here it is:\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``), { ok: true, value })
  })

  test('finds the fenced JSON after a sentence with braces', () => {
    assert.deepEqual(extractJson('For {x}:\n```json\n{"a":1}\n```'), { ok: true, value: { a: 1 } })
  })

  test('fails on text with no object', () => {
    assert.deepEqual(extractJson('nada'), { ok: false })
  })
})
