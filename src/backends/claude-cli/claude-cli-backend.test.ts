import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { claudeFixture, fakeClaude, makeTempDir, recordedEvents } from '../../testing/fake-claude.ts'
import { BackendError } from '../backend.ts'
import { ClaudeCliBackend } from './claude-cli-backend.ts'

const rejectsWith = (outcome: Promise<unknown>, reason: string, message?: RegExp) =>
  assert.rejects(outcome, (error) => {
    assert.ok(error instanceof BackendError)
    assert.equal(error.reason, reason)
    if (message) assert.match(error.message, message)
    return true
  })

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('ClaudeCliBackend', () => {
  const originalEnv = process.env
  let fake: ReturnType<typeof fakeClaude>

  const useFake = (overrides: Record<string, string> = {}) => {
    fake = fakeClaude(overrides)
    process.env = fake.env
  }

  beforeEach(() => useFake())

  afterEach(() => {
    process.env = originalEnv
  })

  test('sends the prompt through stdin and runs in the requested directory', async () => {
    const cwd = makeTempDir()

    await new ClaudeCliBackend().run({ prompt: 'Responde exactamente: pong', cwd })

    const [call] = fake.calls()
    assert.equal(call.stdin, 'Responde exactamente: pong')
    assert.equal(call.cwd, cwd)
    assert.ok(!call.argv.includes('Responde exactamente: pong'))
  })

  test('gives every claude process the pid of the process running the agents as PERIGEO_RUN_PID', async () => {
    await new ClaudeCliBackend().run({ prompt: 'uno', cwd: makeTempDir() })
    await new ClaudeCliBackend().run({ prompt: 'dos', cwd: makeTempDir() })

    assert.deepEqual(
      fake.calls().map((call) => call.runPid),
      [String(process.pid), String(process.pid)],
    )
  })

  test('asks for stream-json output in print mode', async () => {
    await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    const [call] = fake.calls()
    assert.deepEqual(call.argv.slice(0, 4), ['-p', '--output-format', 'stream-json', '--verbose'])
  })

  test('passes the model through', async () => {
    await new ClaudeCliBackend().run({ prompt: 'hola', model: 'haiku', cwd: makeTempDir() })

    const [call] = fake.calls()
    assert.deepEqual(call.argv.slice(-2), ['--model', 'haiku'])
  })

  test('normalizes the result event of the recorded run', async () => {
    const recorded = recordedEvents('text-success.jsonl').find((event) => event.type === 'result')
    const haiku = recorded.modelUsage['claude-haiku-5-5']
    const tokens = {
      inputTokens: haiku.inputTokens,
      outputTokens: haiku.outputTokens,
      cacheReadTokens: haiku.cacheReadInputTokens,
      cacheWriteTokens: haiku.cacheCreationInputTokens,
      costUsd: haiku.costUSD,
    }

    const result = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(result, {
      output: 'pong',
      usage: { ...tokens, turns: recorded.num_turns, toolCalls: {}, models: { 'claude-haiku-5-5': tokens } },
    })
  })

  test('adds up the usage of every model, including the ones the usage field leaves out', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('models-and-tools.synthetic.jsonl') })

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.models, {
      'claude-haiku-5-5': {
        inputTokens: 2837,
        outputTokens: 28,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0.0002977,
      },
      'claude-opus-5-5': {
        inputTokens: 28,
        outputTokens: 5475,
        cacheReadTokens: 712379,
        cacheWriteTokens: 67348,
        costUsd: 0.7908718,
      },
    })
    assert.deepEqual(
      { ...usage, costUsd: Number(usage.costUsd?.toFixed(7)), models: undefined },
      {
        inputTokens: 2865,
        outputTokens: 5503,
        cacheReadTokens: 712379,
        cacheWriteTokens: 67348,
        costUsd: 0.7911695,
        turns: 4,
        toolCalls: { Bash: 2, Agent: 1 },
        models: undefined,
      },
    )
  })

  test('throws a typed failure when claude exits with an error', async () => {
    useFake({ FAKE_CLAUDE_EXIT_CODE: '1' })

    await assert.rejects(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }), (error) => {
      assert.ok(error instanceof BackendError)
      assert.equal(error.reason, 'error')
      return true
    })
  })

  test('recognizes the subscription usage limit', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('usage-limit.synthetic.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })

    await rejectsWith(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }), 'usage-limit')
  })

  test('treats an API error claude -p gave up on as a classified error', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('unknown-model.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    await rejectsWith(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), unclassifiedPath }),
      'error',
      /issue with the selected model/,
    )
    assert.equal(existsSync(unclassifiedPath), false)
  })

  test('saves the whole output it cannot classify and fails with reason error', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    await rejectsWith(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), unclassifiedPath }), 'error')
    assert.equal(readFileSync(unclassifiedPath, 'utf8'), readFileSync(claudeFixture('interrupted.jsonl'), 'utf8'))
  })

  test('fails with spawn-failed when the claude binary is not in the PATH', async () => {
    process.env = { ...originalEnv, PATH: makeTempDir() }

    await rejectsWith(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }),
      'spawn-failed',
      /claude binary was not found/,
    )
  })

  test('kills the claude process when the request is aborted and fails with the abort reason', async () => {
    useFake({ FAKE_CLAUDE_DELAY_MS: '10000' })
    const controller = new AbortController()
    const outcome = new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), signal: controller.signal })
    while (!existsSync(fake.env.FAKE_CLAUDE_RECORD)) await new Promise((resolve) => setTimeout(resolve, 10))

    controller.abort(new BackendError('timeout', 'too slow'))

    await rejectsWith(outcome, 'timeout')
    assert.equal(isAlive(fake.calls()[0].pid), false)
  })
})
