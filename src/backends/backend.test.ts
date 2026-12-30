import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { addTokens, BackendError, countToolCalls, NO_TOKENS, startFailureReason } from './backend.ts'

const usage = (costUsd: number | null) => ({
  inputTokens: 1,
  outputTokens: 2,
  cacheReadTokens: 3,
  cacheWriteTokens: 4,
  costUsd,
})

describe('backend', () => {
  test('addTokens adds every count and the cost, and an unknown cost makes the sum unknown', () => {
    assert.deepEqual(addTokens(usage(0.5), usage(0.25)), {
      inputTokens: 2,
      outputTokens: 4,
      cacheReadTokens: 6,
      cacheWriteTokens: 8,
      costUsd: 0.75,
    })
    assert.equal(addTokens(usage(null), usage(0.25)).costUsd, null)
    assert.equal(addTokens(usage(0.25), usage(null)).costUsd, null)
    assert.deepEqual(addTokens(NO_TOKENS, usage(1)), usage(1))
  })

  test('countToolCalls counts the calls of each tool name', () => {
    assert.deepEqual(countToolCalls(['Read', 'Bash', 'Read']), { Read: 2, Bash: 1 })
    assert.deepEqual(countToolCalls([]), {})
  })

  test('BackendError derives the agent failure reason from its reason unless the details give one', () => {
    const expected = [
      ['error', 'unclassified'],
      ['schema-mismatch', 'schema-mismatch'],
      ['timeout', 'timeout'],
      ['usage-limit', 'usage-limit'],
      ['spawn-failed', 'spawn-failed'],
      ['cancelled', 'cancelled'],
    ] as const
    for (const [reason, failureReason] of expected) {
      const error = new BackendError(reason, 'boom')
      assert.equal(error.name, 'BackendError')
      assert.equal(error.message, 'boom')
      assert.equal(error.reason, reason)
      assert.deepEqual(error.details, { failureReason })
    }
    const given = new BackendError('error', 'denied', { failureReason: 'not-authenticated', retryAt: 'later' })
    assert.deepEqual(given.details, { failureReason: 'not-authenticated', retryAt: 'later' })
  })

  test('startFailureReason tells a missing binary from another start failure', () => {
    const missing = Object.assign(new Error('spawn x ENOENT'), { code: 'ENOENT' })
    const denied = Object.assign(new Error('spawn x EACCES'), { code: 'EACCES' })
    assert.equal(startFailureReason(missing), 'binary-not-found')
    assert.equal(startFailureReason(denied), 'spawn-failed')
  })
})
