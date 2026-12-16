import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { BackendError } from '../backends/backend.ts'
import { makeTempDir } from '../testing/fake-claude.ts'
import { ExecBackend } from './exec-backend.ts'

const RULE = 'exec rule {"label":"test:*"}'

const sh = (block: string) => `Run this and report the output.\n\n\`\`\`sh\n${block}\n\`\`\`\n`

const exec = (
  prompt: string,
  request: { cwd?: string; schema?: object; signal?: AbortSignal; onProcessGroup?: (pgid: number) => void } = {},
) => new ExecBackend(RULE).run({ prompt, cwd: request.cwd ?? makeTempDir(), ...request })

const failure = (reason: string, message: RegExp | string) => (error: unknown) => {
  assert.ok(error instanceof BackendError)
  assert.equal(error.reason, reason)
  if (typeof message === 'string') assert.equal(error.message, message)
  else assert.match(error.message, message)
  return true
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

describe('the exec backend', () => {
  test('runs the sh block with sh in the cwd of the run and gives its stdout, trimmed, with zero usage', async () => {
    const cwd = makeTempDir()

    const result = await exec(sh('echo "  $(pwd)"\necho ignored >&2\necho'), { cwd })

    assert.equal(result.output, cwd)
    assert.deepEqual(result.usage, {
      inputTokens: 0,
      outputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0,
      turns: 0,
      toolCalls: {},
      models: {},
    })
  })

  test('keeps a multi-line block intact as one script, with the environment of the perigee process', async (t) => {
    process.env.PERIGEE_EXEC_PROBE = 'from-perigee'
    t.after(() => delete process.env.PERIGEE_EXEC_PROBE)

    const result = await exec(
      sh('mkdir sub\ncd sub\nword=$PERIGEE_EXEC_PROBE\nprintf "%s %s" "$word" "$(basename "$(pwd)")"'),
    )

    assert.equal(result.output, 'from-perigee sub')
  })

  test('with a schema parses stdout as JSON and validates it', async () => {
    const schema = { type: 'object', properties: { passed: { type: 'integer' } }, required: ['passed'] }

    const result = await exec(sh('echo \'{"passed": 3}\''), { schema })

    assert.deepEqual(result.output, { passed: 3 })
  })

  test('with a schema fails when stdout is not JSON, with the exit code and the stderr', async () => {
    await assert.rejects(
      exec(sh('echo all tests passed'), { schema: { type: 'object' } }),
      failure('schema-mismatch', `${RULE}: the sh block exited with code 0 and its output is not JSON`),
    )
    await assert.rejects(
      exec(sh('echo all tests passed\necho DIAGNOSTIC >&2'), { schema: { type: 'object' } }),
      failure('schema-mismatch', `${RULE}: the sh block exited with code 0 and its output is not JSON: DIAGNOSTIC`),
    )
  })

  test('with a schema fails when stdout does not match it', async () => {
    const schema = { type: 'object', properties: { passed: { type: 'integer' } }, required: ['passed'] }

    await assert.rejects(
      exec(sh('echo \'{"passed": "three"}\'\necho DIAGNOSTIC >&2'), { schema }),
      failure(
        'schema-mismatch',
        `${RULE}: the sh block exited with code 0 and its output does not match the schema: data/passed must be integer: DIAGNOSTIC`,
      ),
    )
  })

  test('two schemas with the same $id validate one after the other', async () => {
    const schema = () => ({ $id: 'https://example.test/result', type: 'object' })

    await exec(sh("echo '{}'"), { schema: schema() })
    const result = await exec(sh("echo '{}'"), { schema: schema() })

    assert.deepEqual(result.output, {})
  })

  test('a block that prints more than the stdout limit is killed and fails', async () => {
    await assert.rejects(
      exec(sh('yes 0123456789')),
      failure('error', `${RULE}: the sh block printed more than 10000000 characters`),
    )
  })

  test('a non-zero exit fails with the exit code and the stderr', async () => {
    await assert.rejects(
      exec(sh('echo partial\necho "2 tests failed" >&2\nexit 3')),
      failure('error', `${RULE}: the sh block exited with code 3: 2 tests failed`),
    )
  })

  const failureReasonOf = (outcome: Promise<unknown>) =>
    outcome.then(
      () => undefined,
      (error: BackendError) => error.details.failureReason,
    )

  test('names a non-zero exit and a too long stdout command-failed, and a killed block killed', async () => {
    assert.deepEqual(
      [
        await failureReasonOf(exec(sh('exit 3'))),
        await failureReasonOf(exec(sh('yes 0123456789'))),
        await failureReasonOf(exec(sh('kill -KILL $$'))),
      ],
      ['command-failed', 'command-failed', 'killed'],
    )
  })

  test('a non-zero exit gives only the tail of a long stderr', async () => {
    const error = await exec(sh('i=0; while [ $i -lt 500 ]; do echo "line $i" >&2; i=$((i+1)); done; exit 1')).catch(
      (caught: Error) => caught,
    )

    assert.ok(error instanceof BackendError)
    const [, stderr] = error.message.split('exited with code 1: ')
    assert.equal(stderr.length, 2000)
    assert.ok(stderr.endsWith('line 499'))
  })

  test('a prompt with no sh or bash block fails and names the rule, with no guess from the prose', async () => {
    await assert.rejects(
      exec('Run `npm test` and report.\n\n```js\nconsole.log(1)\n```'),
      failure('error', `${RULE}: the prompt has no fenced sh or bash block`),
    )
  })

  test('the abort of the signal kills the block and the commands that it started', async () => {
    const cwd = makeTempDir()
    const controller = new AbortController()
    const reason = new BackendError('timeout', 'too slow')
    const running = exec(sh('sleep 30 &\necho $! > child.pid\nwait'), { cwd, signal: controller.signal })
    const pidFile = join(cwd, 'child.pid')
    while (!existsSync(pidFile) || readFileSync(pidFile, 'utf8') === '') await sleep(10)
    const child = Number(readFileSync(pidFile, 'utf8'))

    controller.abort(reason)

    await assert.rejects(running, (error) => error === reason)
    for (let tries = 0; alive(child) && tries < 100; tries++) await sleep(10)
    assert.equal(alive(child), false)
  })

  test('a command that the block leaves in the background, with its output redirected, stays alive after the block', async (t) => {
    const cwd = makeTempDir()

    const result = await exec(sh('sleep 30 >/dev/null 2>&1 &\necho $! > child.pid\necho done'), { cwd })

    const child = Number(readFileSync(join(cwd, 'child.pid'), 'utf8'))
    t.after(() => process.kill(child, 'SIGKILL'))
    assert.equal(result.output, 'done')
    await sleep(100)
    assert.equal(alive(child), true)
  })

  test('a command that the block leaves in the background without redirecting output does not block the agent and reports its process group', async (t) => {
    const cwd = makeTempDir()
    const groups: number[] = []

    const result = await exec(sh('sleep 30 &\necho $! > child.pid\necho done'), {
      cwd,
      onProcessGroup: (pgid) => groups.push(pgid),
    })

    const child = Number(readFileSync(join(cwd, 'child.pid'), 'utf8'))
    t.after(() => {
      try {
        process.kill(-groups[0], 'SIGKILL')
      } catch {
        // Already dead.
      }
      try {
        process.kill(child, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })
    assert.equal(result.output, 'done')
    assert.equal(groups.length, 1)
    assert.equal(alive(child), true)
  })

  test('flushes large stdout completely when no background process remains in the group', async () => {
    const cwd = makeTempDir()
    const result = await exec(sh(`"${process.execPath}" -e "process.stdout.write('x'.repeat(2_000_000))"`), { cwd })
    assert.equal((result.output as string).length, 2_000_000)
  })

  test('a signal that aborted before the start runs nothing', async () => {
    const cwd = makeTempDir()
    const reason = new BackendError('cancelled', 'the run was stopped')

    await assert.rejects(
      exec(sh('echo ran > marker'), { cwd, signal: AbortSignal.abort(reason) }),
      (error) => error === reason,
    )

    assert.equal(existsSync(join(cwd, 'marker')), false)
  })

  test('a shell that cannot start is a spawn failure', async (t) => {
    const path = process.env.PATH
    process.env.PATH = makeTempDir()
    t.after(() => {
      process.env.PATH = path
    })

    await assert.rejects(exec(sh('echo a')), failure('spawn-failed', /^sh could not start: /))
    assert.equal(await failureReasonOf(exec(sh('echo a'))), 'binary-not-found')
  })

  test('takes no backend slot and is named exec', () => {
    const backend = new ExecBackend(RULE)

    assert.equal(backend.name, 'exec')
    assert.equal(backend.maxConcurrency, Number.POSITIVE_INFINITY)
  })
})
