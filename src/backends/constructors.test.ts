import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { ExecBackend } from '../exec/exec-backend.ts'
import { RunDirectory } from '../journal/run-directory.ts'
import { RunError } from '../runtime/run-workflow.ts'
import { Semaphore } from '../runtime/semaphore.ts'
import { makeTempDir } from '../testing/fake-claude.ts'
import { ANTIGRAVITY_CLI_DEFAULTS, AntigravityCliBackend } from './antigravity-cli/antigravity-cli-backend.ts'
import { type AgentRequest, BackendError } from './backend.ts'
import { CLAUDE_CLI_DEFAULTS, ClaudeCliBackend } from './claude-cli/claude-cli-backend.ts'
import { CODEX_CLI_DEFAULTS, CodexCliBackend } from './codex-cli/codex-cli-backend.ts'
import { FakeBackend } from './fake-backend.ts'
import { OPENCODE_CLI_DEFAULTS, OpencodeCliBackend } from './opencode-cli/opencode-cli-backend.ts'

const request = (prompt: string) => ({ prompt, cwd: makeTempDir() }) as AgentRequest

describe('constructors', () => {
  test('each CLI backend takes its defaults or its settings and sets maxConcurrency from them', () => {
    const backends = [
      [ClaudeCliBackend, CLAUDE_CLI_DEFAULTS, 'claude-cli'],
      [CodexCliBackend, CODEX_CLI_DEFAULTS, 'codex-cli'],
      [OpencodeCliBackend, OPENCODE_CLI_DEFAULTS, 'opencode-cli'],
      [AntigravityCliBackend, ANTIGRAVITY_CLI_DEFAULTS, 'antigravity-cli'],
    ] as const
    for (const [Backend, defaults, name] of backends) {
      const byDefault = new Backend()
      assert.equal(byDefault.name, name)
      assert.equal(byDefault.maxConcurrency, defaults.concurrency)
      assert.equal(new Backend({ ...defaults, concurrency: 2 } as never).maxConcurrency, 2)
    }
  })

  test('ExecBackend has unlimited concurrency and names its rule in the missing-block error', async () => {
    const backend = new ExecBackend('rule-x')
    assert.equal(backend.name, 'exec')
    assert.equal(backend.maxConcurrency, Number.POSITIVE_INFINITY)
    await assert.rejects(backend.run(request('no block')), (error: Error) => {
      assert.ok(error instanceof BackendError)
      assert.match(error.message, /^rule-x: the prompt has no fenced sh or bash block/)
      return true
    })
  })

  test('FakeBackend defaults, records requests and tracks the largest number in flight', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const backend = new FakeBackend(async () => {
      await gate
      return 'ok'
    })
    assert.equal(backend.name, 'fake')
    assert.equal(backend.maxConcurrency, 6)
    assert.equal(backend.maxInFlight, 0)
    const runs = [backend.run(request('a')), backend.run(request('b')), backend.run(request('c'))]
    release()
    const results = await Promise.all(runs)
    assert.equal(results[0].usage.outputTokens, 0)
    assert.equal(backend.maxInFlight, 3)
    assert.deepEqual(
      backend.requests.map((r) => r.prompt),
      ['a', 'b', 'c'],
    )
    await backend.run(request('d'))
    assert.equal(backend.maxInFlight, 3)
    const named = new FakeBackend(() => 1, { name: 'n', maxConcurrency: 2, outputTokens: () => 5 })
    assert.equal(named.name, 'n')
    assert.equal(named.maxConcurrency, 2)
    assert.equal((await named.run(request('x'))).usage.outputTokens, 5)
  })

  test('BackendError maps its reason to an agent failure reason unless details give one', () => {
    const expected = {
      error: 'unclassified',
      'schema-mismatch': 'schema-mismatch',
      timeout: 'timeout',
      'usage-limit': 'usage-limit',
      'spawn-failed': 'spawn-failed',
      cancelled: 'cancelled',
    } as const
    for (const [reason, failureReason] of Object.entries(expected)) {
      const error = new BackendError(reason as keyof typeof expected, 'm')
      assert.equal(error.name, 'BackendError')
      assert.equal(error.message, 'm')
      assert.equal(error.reason, reason)
      assert.deepEqual(error.details, { failureReason })
    }
    const given = new BackendError('error', 'm', { failureReason: 'api-error', sessionId: 's' } as never)
    assert.deepEqual(given.details, { failureReason: 'api-error', sessionId: 's' })
  })

  test('RunError keeps its reason and the name Error', () => {
    const error = new RunError('budget-exhausted', 'no budget')
    assert.equal(error.reason, 'budget-exhausted')
    assert.equal(error.name, 'Error')
    assert.equal(error.message, 'no budget')
  })

  test('RunDirectory creates its agents folder and numbers events above the given sequence', () => {
    const path = join(makeTempDir(), 'nested', 'run')
    const fresh = new RunDirectory(path)
    assert.ok(existsSync(join(path, 'agents')))
    fresh.append({ type: 'run-start' } as never)
    const reopened = new RunDirectory(path, 7)
    reopened.append({ type: 'run-end' } as never)
    const seqs = readFileSync(join(path, 'journal.jsonl'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line).seq)
    assert.deepEqual(seqs, [1, 8])
  })

  test('Semaphore runs at most its size at once and hands a freed slot to the longest waiting task', async () => {
    const semaphore = new Semaphore(2)
    let running = 0
    let most = 0
    const order: number[] = []
    const releases: (() => void)[] = []
    const tasks = [0, 1, 2, 3].map((index) =>
      semaphore.run(async () => {
        running++
        most = Math.max(most, running)
        order.push(index)
        await new Promise<void>((resolve) => releases.push(resolve))
        running--
      }),
    )
    while (releases.length < 2) await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(order, [0, 1])
    releases[0]()
    while (releases.length < 3) await new Promise((resolve) => setImmediate(resolve))
    assert.deepEqual(order, [0, 1, 2])
    releases[1]()
    while (releases.length < 4) await new Promise((resolve) => setImmediate(resolve))
    releases[2]()
    releases[3]()
    await Promise.all(tasks)
    assert.deepEqual(order, [0, 1, 2, 3])
    assert.equal(most, 2)
  })
})
