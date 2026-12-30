import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, test } from 'node:test'
import { FAKE_AGY, type FakeAgyTurn, fakeAgy, recordedTurn } from '../../testing/fake-agy.ts'
import { makeTempDir } from '../../testing/fake-claude.ts'
import { type AgentRequest, BackendError } from '../backend.ts'
import { ANTIGRAVITY_CLI_DEFAULTS, AntigravityCliBackend, agyErrorOf, inputLine } from './antigravity-cli-backend.ts'

const SCHEMA = {
  type: 'object',
  properties: { ok: { type: 'boolean' } },
  required: ['ok'],
  additionalProperties: false,
}

const IMPOSSIBLE = {
  type: 'object',
  properties: { n: { type: 'integer', minimum: 5, maximum: 3 } },
  required: ['n'],
  additionalProperties: false,
}

const failureOf = (outcome: Promise<unknown>) =>
  outcome.then(
    () => assert.fail('the run did not fail'),
    (error: unknown) => {
      assert.ok(error instanceof BackendError)
      return { reason: error.reason, message: error.message, details: error.details }
    },
  )

const argAfter = (argv: string[], flag: string) => argv[argv.indexOf(flag) + 1]

describe('AntigravityCliBackend', () => {
  const originalEnv = process.env
  let fake: ReturnType<typeof fakeAgy>

  const backend = (turns: FakeAgyTurn[], settings = {}) => {
    fake = fakeAgy(turns)
    process.env = fake.env
    return new AntigravityCliBackend({ ...ANTIGRAVITY_CLI_DEFAULTS, binary: FAKE_AGY, ...settings })
  }

  const run = (turn: FakeAgyTurn, request: Partial<AgentRequest> = {}, settings = {}) =>
    backend([turn], settings).run({ prompt: 'hola', cwd: makeTempDir(), ...request })

  afterEach(() => {
    process.env = originalEnv
  })

  test('runs agy in the repo with the prompt as one stream-json line on stdin and returns the recorded answer', async () => {
    const cwd = makeTempDir()

    const result = await backend([recordedTurn('text')]).run({ prompt: 'Responde exactamente: pong', cwd })

    const [call, ...rest] = fake.calls()
    assert.equal(rest.length, 0)
    assert.deepEqual(call.argv, [
      '--output-format',
      'stream-json',
      '--input-format',
      'stream-json',
      '--mode',
      'accept-edits',
    ])
    assert.deepEqual(JSON.parse(call.stdin), {
      event: 'user',
      message: { role: 'user', content: 'Responde exactamente: pong' },
    })
    assert.equal(call.stdin, inputLine('Responde exactamente: pong'))
    assert.equal(call.cwd, cwd)
    assert.equal(call.runPid, String(process.pid))
    assert.equal(result.output, 'pong')
    assert.equal(result.effectivePermissionMode, 'request-review')
    const tokens = { inputTokens: 33422, outputTokens: 2, cacheReadTokens: 0, cacheWriteTokens: 0, costUsd: null }
    assert.deepEqual(result.usage, {
      ...tokens,
      turns: 1,
      toolCalls: {},
      permissionDenials: {},
      models: { 'gemini-4-carbon': tokens },
    })
  })

  test('passes the model and the effort as written, and the schema as JSON', async () => {
    await run(recordedTurn('schema'), { model: 'gemini-4-carbon', effort: 'xhigh', schema: SCHEMA })

    const { argv } = fake.calls()[0]
    assert.equal(argAfter(argv, '--model'), 'gemini-4-carbon')
    assert.equal(argAfter(argv, '--effort'), 'xhigh')
    assert.deepEqual(JSON.parse(argAfter(argv, '--json-schema')), SCHEMA)
  })

  test('leaves out the model, the effort and the schema that the request does not give', async () => {
    await run(recordedTurn('text'))

    const { argv } = fake.calls()[0]
    for (const flag of ['--model', '--effort', '--json-schema']) assert.equal(argv.includes(flag), false)
  })

  test('passes the mode of the settings', async () => {
    await run(recordedTurn('text'), {}, { mode: 'plan' })

    assert.equal(argAfter(fake.calls()[0].argv, '--mode'), 'plan')
  })

  test('approves every permission, with no mode, when skipPermissions is set', async () => {
    const result = await run(recordedTurn('tools'), {}, { skipPermissions: true })

    const { argv } = fake.calls()[0]
    assert.equal(argv.includes('--dangerously-skip-permissions'), true)
    assert.equal(argv.includes('--mode'), false)
    assert.equal(result.effectivePermissionMode, 'always-proceed')
  })

  test('puts the definition of the agent type before the prompt', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await backend([recordedTurn('text')]).run({ prompt: 'uno', cwd, agentType: 'reviewer' })

    const call = fake.calls()[0]
    assert.equal(JSON.parse(call.stdin).message.content, 'Review with care.\n\nuno')
    assert.equal(call.argv.includes('--agent'), false)
  })

  test('asks for the language before the prompt', async () => {
    await run(recordedTurn('text'), { prompt: 'uno' }, { language: 'English' })

    assert.equal(JSON.parse(fake.calls()[0].stdin).message.content, 'Write every answer in English.\n\nuno')
  })

  test('asks for the language before the definition of the agent type', async () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'reviewer.md'), '---\nname: reviewer\n---\nReview with care.\n')

    await run(recordedTurn('text'), { prompt: 'uno', cwd, agentType: 'reviewer' }, { language: 'English' })

    const { content } = JSON.parse(fake.calls()[0].stdin).message
    assert.equal(content, 'Write every answer in English.\n\nReview with care.\n\nuno')
  })

  test('fails before it starts agy when the agent type has no definition', async () => {
    const failure = await failureOf(run(recordedTurn('text'), { agentType: 'ghost' }))

    assert.equal(failure.reason, 'error')
    assert.match(failure.message, /no agent definition found for ghost/)
  })

  test('returns the structured output of the recorded result when it matches the schema', async () => {
    const result = await run(recordedTurn('schema'), { schema: SCHEMA })

    assert.deepEqual(result.output, { ok: true })
  })

  test('names a recorded run that gave up on an impossible schema schema-mismatch', async () => {
    const failure = await failureOf(run(recordedTurn('schema-mismatch'), { schema: IMPOSSIBLE }))

    assert.equal(failure.reason, 'schema-mismatch')
    assert.equal(failure.details.failureReason, 'schema-mismatch')
    assert.match(failure.message, /^agy output does not match the schema/)
  })

  test('names a structured output that does not match the schema of the request schema-mismatch', async () => {
    const failure = await failureOf(run(recordedTurn('schema'), { schema: IMPOSSIBLE }))

    assert.equal(failure.reason, 'schema-mismatch')
  })

  test('counts the tool calls of a recorded run once for each step and adds the tokens of every step', async () => {
    const result = await run(recordedTurn('tools'))

    assert.equal(result.output, 'hecho')
    assert.deepEqual(result.usage.toolCalls, { run_command: 1 })
    assert.equal(result.usage.inputTokens, 54650)
    assert.equal(result.usage.outputTokens, 43)
  })

  test('counts the thinking as output and keeps the cache reads apart', async () => {
    const result = {
      event: 'result',
      result: {
        status: 'SUCCESS',
        response: 'listo\n',
        num_turns: 2,
        usage: { input_tokens: 100, output_tokens: 7, thinking_tokens: 30, cache_read_tokens: 900 },
      },
    }

    const { usage } = await run({ lines: JSON.stringify(result) }, { model: 'gemini-4-neon' })

    assert.deepEqual(usage, {
      inputTokens: 100,
      outputTokens: 37,
      cacheReadTokens: 900,
      cacheWriteTokens: 0,
      costUsd: null,
      turns: 2,
      toolCalls: {},
      permissionDenials: {},
      models: {
        'gemini-4-neon': {
          inputTokens: 100,
          outputTokens: 37,
          cacheReadTokens: 900,
          cacheWriteTokens: 0,
          costUsd: null,
        },
      },
    })
  })

  test('counts the denied actions of a recorded run, which still ends with SUCCESS', async () => {
    const result = await run(recordedTurn('permission-denied'))

    assert.equal(result.output, '')
    assert.deepEqual(result.usage.toolCalls, { run_command: 1 })
    assert.deepEqual(result.usage.permissionDenials, { command: 1 })
  })

  test('passes the denials and the permission mode on to a schema-mismatch', async () => {
    const failure = await failureOf(run(recordedTurn('permission-denied'), { schema: SCHEMA }))

    assert.equal(failure.reason, 'schema-mismatch')
    assert.deepEqual(failure.details.permissionDenials, { command: 1 })
    assert.equal(failure.details.effectivePermissionMode, 'request-review')
  })

  test('reports the start and the end of each command, with its step index as id', async () => {
    const commands: string[] = []

    await run({ ...recordedTurn('tools'), delayMs: 5 }, { onCommand: (state, id) => commands.push(`${state} ${id}`) })

    assert.deepEqual(commands, ['start 3', 'end 3'])
  })

  test('ends a command that agy denied', async () => {
    const commands: string[] = []

    await run(recordedTurn('permission-denied'), { onCommand: (state, id) => commands.push(`${state} ${id}`) })

    assert.deepEqual(commands, ['start 3', 'end 3'])
  })

  test('appends the whole stdout of agy to the transcript of the request', async () => {
    const transcriptPath = join(makeTempDir(), 'agent-1.jsonl')
    const turn = recordedTurn('tools')

    await run(turn, { transcriptPath })

    assert.equal(readFileSync(transcriptPath, 'utf8'), turn.lines)
  })

  test('names a recorded agy with no session not-authenticated and fails the run as spawn-failed', async () => {
    const failure = await failureOf(run(recordedTurn('not-logged-in', 1)))

    assert.equal(failure.reason, 'spawn-failed')
    assert.equal(failure.details.failureReason, 'not-authenticated')
    assert.match(failure.message, /^agy is not authenticated: authentication failed or timed out/)
  })

  test('names an AGY_ERROR with status UNAUTHENTICATED not-authenticated', async () => {
    const stderr = 'AGY_ERROR: {"short_error":"token expired","status":"UNAUTHENTICATED","retryable":false}\n'

    const failure = await failureOf(run({ stderr, exitCode: 1 }))

    assert.equal(failure.details.failureReason, 'not-authenticated')
  })

  test('names a quota that AGY_ERROR reports as RESOURCE_EXHAUSTED usage-limit', async () => {
    const failure = await failureOf(run(recordedTurn('usage-limit.synthetic', 1)))

    assert.equal(failure.reason, 'usage-limit')
    assert.equal(failure.details.failureReason, 'usage-limit')
    assert.equal(failure.details.effectivePermissionMode, 'request-review')
    assert.match(failure.message, /NON_RETRYABLE_QUOTA_EXCEEDED/)
  })

  test('names a failed turn whose error gives HTTP 429 usage-limit', async () => {
    const result = { event: 'result', result: { status: 'ERROR', error: '429 Too Many Requests' } }

    const failure = await failureOf(run({ lines: `${JSON.stringify(result)}\n`, exitCode: 1 }))

    assert.equal(failure.reason, 'usage-limit')
  })

  test('returns the answer of a turn that succeeded after a RESOURCE_EXHAUSTED on stderr', async () => {
    const stderr = 'AGY_ERROR: {"short_error":"quota exceeded","status":"RESOURCE_EXHAUSTED","retryable":true}\n'

    const result = await run({ ...recordedTurn('text'), stderr })

    assert.equal(result.output, 'pong')
  })

  test('names a run with no structured_output schema-mismatch, also when the schema accepts anything', async () => {
    const failure = await failureOf(run(recordedTurn('schema-mismatch'), { schema: {} }))

    assert.equal(failure.reason, 'schema-mismatch')
    assert.match(failure.message, /no structured_output/)
  })

  test('returns a JSON null structured_output when the schema accepts it', async () => {
    const result = { event: 'result', result: { status: 'SUCCESS', structured_output: null } }

    const { output } = await run({ lines: `${JSON.stringify(result)}\n` }, { schema: { type: 'null' } })

    assert.equal(output, null)
  })

  test('names another AGY_ERROR api-error and keeps the output', async () => {
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')
    const stderr = 'AGY_ERROR: {"short_error":"backend unavailable","status":"UNAVAILABLE","retryable":true}\n'

    const failure = await failureOf(
      run({ lines: '{"event":"init","init":{}}\n', stderr, exitCode: 1 }, { unclassifiedPath }),
    )

    assert.equal(failure.reason, 'error')
    assert.equal(failure.details.failureReason, 'api-error')
    assert.match(failure.message, /backend unavailable/)
    assert.equal(readFileSync(unclassifiedPath, 'utf8'), '{"event":"init","init":{}}\n')
  })

  test('fails the agent with reason error, with no crash, when the unclassified output cannot be saved', async () => {
    const unclassifiedPath = join(makeTempDir(), 'unclassified', `${'x'.repeat(300)}.jsonl`)

    const failure = await failureOf(run(recordedTurn('unknown-model', 1), { unclassifiedPath }))

    assert.equal(failure.reason, 'error')
  })

  test('names a recorded unknown model unclassified, with the error of agy, and keeps the output', async () => {
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    const failure = await failureOf(
      run(recordedTurn('unknown-model', 1), { model: 'perigee-unknown-model', unclassifiedPath }),
    )

    assert.equal(failure.reason, 'error')
    assert.equal(failure.details.failureReason, 'unclassified')
    assert.match(failure.message, /^agy failed with exit code 1: invalid model selection/)
    assert.match(readFileSync(unclassifiedPath, 'utf8'), /invalid model selection/)
  })

  test('names a run with no result unclassified, also when agy exits with 0', async () => {
    const failure = await failureOf(run({ lines: 'not json\n', stderr: 'boom\n' }))

    assert.equal(failure.details.failureReason, 'unclassified')
    assert.match(failure.message, /exit code 0: boom/)
  })

  test('names an agy killed by a signal it did not get from perigee killed, and keeps its output', async () => {
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    const failure = await failureOf(run({ ...recordedTurn('text'), signal: 'SIGKILL' }, { unclassifiedPath }))

    assert.equal(failure.reason, 'error')
    assert.equal(failure.details.failureReason, 'killed')
    assert.match(failure.message, /^agy was killed by SIGKILL/)
    assert.equal(existsSync(unclassifiedPath), true)
  })

  test('names a binary that is not there binary-not-found and fails the run as spawn-failed', async () => {
    const failure = await failureOf(run(recordedTurn('text'), {}, { binary: join(makeTempDir(), 'missing') }))

    assert.equal(failure.reason, 'spawn-failed')
    assert.equal(failure.details.failureReason, 'binary-not-found')
  })

  test('gives the process group of agy to the request', async () => {
    const groups: number[] = []

    await run(recordedTurn('text'), { onProcessGroup: (pgid) => groups.push(pgid) })

    assert.equal(groups.length, 1)
  })

  test('kills agy and rejects with the abort reason when the agent is cancelled', async () => {
    const controller = new AbortController()
    const outcome = run({ ...recordedTurn('text'), hangMs: 5000 }, { signal: controller.signal })
    setTimeout(() => controller.abort(new BackendError('cancelled', 'stopped')), 200)

    const failure = await failureOf(outcome)

    assert.equal(failure.reason, 'cancelled')
  })

  test('rejects an agent cancelled before it starts and does not start agy', async () => {
    const failure = await failureOf(
      run(recordedTurn('text'), { signal: AbortSignal.abort(new BackendError('cancelled', 'stopped')) }),
    )

    assert.equal(failure.reason, 'cancelled')
    assert.deepEqual(fake.calls(), [])
  })

  test('ends an open command when the agent is cancelled and reports no command after that', async () => {
    const step = (state: string) =>
      JSON.stringify({
        event: 'step_update',
        step_update: { step_index: 3, step_type: 'tool', tool_name: 'run_command', state },
      })
    const commands: string[] = []
    const controller = new AbortController()
    const outcome = run(
      { lines: `${step('ACTIVE')}\n${step('DONE')}\n`, delayMs: 1000 },
      { signal: controller.signal, onCommand: (state, id) => commands.push(`${state} ${id}`) },
    )
    setTimeout(() => controller.abort(new BackendError('cancelled', 'stopped')), 300)

    await failureOf(outcome)

    assert.deepEqual(commands, ['start 3', 'end 3'])
  })

  test('names an agy that exits before it reads a long prompt unclassified, with no crash', async () => {
    const failure = await failureOf(
      new AntigravityCliBackend({ ...ANTIGRAVITY_CLI_DEFAULTS, binary: 'true' }).run({
        prompt: 'x'.repeat(1 << 20),
        cwd: makeTempDir(),
      }),
    )

    assert.equal(failure.reason, 'error')
    assert.equal(failure.details.failureReason, 'unclassified')
  })
})

describe('agyErrorOf', () => {
  test('reads the AGY_ERROR line of stderr', () => {
    assert.deepEqual(agyErrorOf('error: x\nAGY_ERROR: {"status":"DEADLINE_EXCEEDED","reason":"print_timeout"}\n'), {
      status: 'DEADLINE_EXCEEDED',
      reason: 'print_timeout',
    })
  })

  test('gives nothing for a stderr with no AGY_ERROR or with one that is not JSON', () => {
    assert.equal(agyErrorOf('error: x\n'), undefined)
    assert.equal(agyErrorOf('AGY_ERROR: {broken\n'), undefined)
  })
})
