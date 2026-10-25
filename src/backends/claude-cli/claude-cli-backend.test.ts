import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { fakeClaude, makeTempDir, recordedEvents } from '../../testing/fake-claude.ts'
import { BackendError } from '../backend.ts'
import { ClaudeCliBackend } from './claude-cli-backend.ts'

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
    const events = recordedEvents('text-success.jsonl')
    const init = events.find((event) => event.type === 'system' && event.subtype === 'init')
    const recorded = events.find((event) => event.type === 'result')

    const result = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(result, {
      output: 'pong',
      usage: {
        inputTokens: recorded.usage.input_tokens,
        outputTokens: recorded.usage.output_tokens,
        costUsd: recorded.total_cost_usd,
      },
      model: init.model,
    })
  })

  test('throws a typed failure when claude exits with an error', async () => {
    useFake({ FAKE_CLAUDE_EXIT_CODE: '1' })

    await assert.rejects(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }), (error) => {
      assert.ok(error instanceof BackendError)
      assert.equal(error.reason, 'error')
      return true
    })
  })
})
