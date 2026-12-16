import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { claudeFixture, fakeClaude, makeTempDir, recordedEvents } from '../../testing/fake-claude.ts'
import { BackendError } from '../backend.ts'
import { CLAUDE_CLI_DEFAULTS, ClaudeCliBackend } from './claude-cli-backend.ts'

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

  test('gives every claude process the pid of the process running the agents as PERIGEE_RUN_PID', async () => {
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
      usage: {
        ...tokens,
        turns: recorded.num_turns,
        toolCalls: {},
        permissionDenials: {},
        models: { 'claude-haiku-5-5': tokens },
      },
      effectivePermissionMode: 'acceptEdits',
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
        permissionDenials: {},
        models: undefined,
      },
    )
  })

  test('counts the denied tool uses of the result event by tool name, without their input', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('permission-denials.synthetic.jsonl') })

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.permissionDenials, { Bash: 2, Write: 1 })
    assert.doesNotMatch(JSON.stringify(usage), /rm -rf|etc\/hosts|toolu_/)
  })

  test('reports no denials when the result event of an older claude has no permission_denials', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('models-and-tools.synthetic.jsonl') })
    assert.ok(!('permission_denials' in recordedEvents('models-and-tools.synthetic.jsonl').at(-1)))

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.permissionDenials, {})
  })

  const withResult = (changes: Record<string, unknown>) => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const events = recordedEvents('permission-denials.synthetic.jsonl')
    const lines = events.map((event) => JSON.stringify(event.type === 'result' ? { ...event, ...changes } : event))
    writeFileSync(path, `${lines.join('\n')}\n`)
    return path
  }

  test('passes the denials of a result event with an error on to the failure', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withResult({ is_error: true, subtype: 'error_max_turns', terminal_reason: 'max_turns' }),
      FAKE_CLAUDE_EXIT_CODE: '1',
    })

    await assert.rejects(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }), (error) => {
      assert.ok(error instanceof BackendError)
      assert.equal(error.reason, 'error')
      assert.deepEqual(error.details.permissionDenials, { Bash: 2, Write: 1 })
      return true
    })
  })

  test('reports no denials when permission_denials is not an array', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: withResult({ permission_denials: { tool_name: 'Bash' } }) })

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.permissionDenials, {})
  })

  test('drops the denials whose tool_name is not a non-empty text', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withResult({
        permission_denials: [{ tool_name: 'Bash' }, {}, { tool_name: '' }, { tool_name: 7 }, null, 'Bash'],
      }),
    })

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.permissionDenials, { Bash: 1 })
  })

  const withInit = (changes: Record<string, unknown>) => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const lines = recordedEvents('text-success.jsonl').map((event) =>
      JSON.stringify(event.subtype === 'init' ? { ...event, ...changes } : event),
    )
    writeFileSync(path, `${lines.join('\n')}\n`)
    return path
  }

  const withMode = (permissionMode: string) => new ClaudeCliBackend({ ...CLAUDE_CLI_DEFAULTS, permissionMode })

  test('counts the denials of a real run that claude started in default mode', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('auto-mode-unavailable.jsonl'), FAKE_CLAUDE_KEEP_MODE: '1' })

    const result = await withMode('manual').run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(result.usage.permissionDenials, { Bash: 2, Write: 1, Edit: 2 })
    assert.equal(result.effectivePermissionMode, 'default')
  })

  test('reports the permission mode that claude says it started in', async () => {
    const result = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.equal(result.effectivePermissionMode, 'acceptEdits')
  })

  test('stops claude as soon as it starts in a permission mode other than the requested one', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: claudeFixture('auto-mode-unavailable.jsonl'),
      FAKE_CLAUDE_HOLD_MS: '10000',
      FAKE_CLAUDE_KEEP_MODE: '1',
    })
    const startedAt = Date.now()

    await assert.rejects(withMode('auto').run({ prompt: 'hola', cwd: makeTempDir() }), (error) => {
      assert.ok(error instanceof BackendError)
      assert.equal(error.reason, 'spawn-failed')
      assert.equal(
        error.message,
        'claude started in permission mode "default" instead of "auto": auto mode is not available on this machine (check disableAutoMode in the Claude Code settings)',
      )
      assert.equal(error.details.effectivePermissionMode, 'default')
      return true
    })
    assert.ok(Date.now() - startedAt < 5000)
    assert.equal(isAlive(fake.calls()[0].pid), false)
  })

  test('names both modes when claude starts in another mode than a requested mode other than auto', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: withInit({ permissionMode: 'default' }), FAKE_CLAUDE_KEEP_MODE: '1' })

    await rejectsWith(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }),
      'spawn-failed',
      /^claude started in permission mode "default" instead of "acceptEdits"$/,
    )
  })

  test('skips the permission mode check when the init event of an older claude has no permissionMode', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: withInit({ permissionMode: undefined }), FAKE_CLAUDE_KEEP_MODE: '1' })

    const result = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.equal(result.output, 'pong')
    assert.ok(!('effectivePermissionMode' in result))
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

  test('fails with reason error, with no crash, when the unclassified output cannot be saved', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })
    const unclassifiedPath = join(makeTempDir(), 'unclassified', `${'x'.repeat(300)}.jsonl`)

    await rejectsWith(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), unclassifiedPath }), 'error')
  })

  test('saves the whole output it cannot classify and fails with reason error', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    await rejectsWith(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), unclassifiedPath }), 'error')
    assert.equal(readFileSync(unclassifiedPath, 'utf8'), readFileSync(claudeFixture('interrupted.jsonl'), 'utf8'))
  })

  test('returns the answer of the last turn when the agent goes on after waiting for a task', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('background-wait.jsonl') })
    const results = recordedEvents('background-wait.jsonl').filter((event) => event.type === 'result')

    const { output, usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.equal(output, 'finished')
    assert.equal(usage.turns, 3)
    assert.equal(usage.costUsd, results.at(-1).modelUsage['claude-opus-5-5'].costUSD)
  })

  test('returns the answer of the last turn after a subagent and a command in the background', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('background-command-and-agent.jsonl') })

    const { output, usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.match(String(output), /^finished/)
    assert.equal(usage.turns, 5)
  })

  test('counts a denial once when several result events of the run repeat it', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('permission-denials-across-turns.synthetic.jsonl') })

    const { usage } = await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() })

    assert.deepEqual(usage.permissionDenials, { Bash: 1, Edit: 1 })
    assert.equal(usage.turns, 3)
  })

  const commandsIn = async (fixturePath: string) => {
    useFake({ FAKE_CLAUDE_FIXTURE: fixturePath })
    const commands: string[] = []
    await new ClaudeCliBackend().run({
      prompt: 'hola',
      cwd: makeTempDir(),
      onCommand: (state, commandId) => commands.push(`${state} ${commandId}`),
    })
    return commands
  }

  const commandsOf = (fixture: string) => commandsIn(claudeFixture(fixture))

  test('reports the start and the end of a command that the agent runs in the foreground', async () => {
    assert.deepEqual(await commandsOf('foreground-command.jsonl'), ['start bwvkbvutc', 'end bwvkbvutc'])
  })

  test('reports the command of a subagent, and not the subagent it delegates to', async () => {
    assert.deepEqual(await commandsOf('subagent-command.jsonl'), ['start b8xwjwnbs', 'end b8xwjwnbs'])
  })

  test('reports no command that runs in the background', async () => {
    assert.deepEqual(await commandsOf('background-commands.jsonl'), [])
  })

  test('appends the whole stdout of claude to the transcript of the request', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('foreground-command.jsonl') })
    const transcriptPath = join(makeTempDir(), 'agent-1.jsonl')

    await new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), transcriptPath })

    assert.equal(readFileSync(transcriptPath, 'utf8'), readFileSync(claudeFixture('foreground-command.jsonl'), 'utf8'))
  })

  // The recorded foreground command, with its task_notification replaced by a task_updated with the given patch.
  const commandsClosedBy = async (patch: Record<string, unknown>) => {
    const lines = readFileSync(claudeFixture('foreground-command.jsonl'), 'utf8').split('\n')
    const fixture = join(makeTempDir(), 'closed-by-update.jsonl')
    writeFileSync(
      fixture,
      lines
        .map((line) =>
          line.includes('"subtype":"task_notification"')
            ? JSON.stringify({ type: 'system', subtype: 'task_updated', task_id: 'bwvkbvutc', patch })
            : line,
        )
        .join('\n'),
    )
    return commandsIn(fixture)
  }

  test('reports the end of a foreground command when a task_updated moves it to the background, and its start again once the turn has ended', async () => {
    assert.deepEqual(await commandsClosedBy({ is_backgrounded: true }), [
      'start bwvkbvutc',
      'end bwvkbvutc',
      'start bwvkbvutc',
    ])
  })

  test('reports the end of a foreground command when a task_updated gives it a status other than running', async () => {
    assert.deepEqual(await commandsClosedBy({ status: 'killed' }), ['start bwvkbvutc', 'end bwvkbvutc'])
  })

  test('does not end a foreground command on a task_updated that keeps it running', async () => {
    assert.deepEqual(await commandsClosedBy({ status: 'running' }), ['start bwvkbvutc'])
  })

  test('reports a command in the background that the agent waits for once its turn has ended', async () => {
    assert.deepEqual(await commandsOf('background-wait.jsonl'), ['start b7q2ocazl', 'end b7q2ocazl'])
  })

  test('reports no command in the background while a subagent of the agent is open', async () => {
    assert.deepEqual(await commandsOf('background-command-and-agent.jsonl'), [
      'start bacgpidci',
      'end bacgpidci',
      'start b0vhrldwo',
      'end b0vhrldwo',
    ])
  })

  test('fails with spawn-failed when the claude binary is not in the PATH', async () => {
    process.env = { ...originalEnv, PATH: makeTempDir() }

    await rejectsWith(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir() }),
      'spawn-failed',
      /claude binary was not found/,
    )
  })

  const failureOf = async (outcome: Promise<unknown>) => {
    const error = await outcome.then(
      () => assert.fail('the agent did not fail'),
      (error: unknown) => error,
    )
    assert.ok(error instanceof BackendError)
    return { reason: error.reason, failureReason: error.details.failureReason, retryAt: error.details.retryAt }
  }

  const run = (backend = new ClaudeCliBackend()) => backend.run({ prompt: 'hola', cwd: makeTempDir() })

  test('names a claude binary that is not in the PATH binary-not-found, from the ENOENT of the spawn', async () => {
    process.env = { ...originalEnv, PATH: makeTempDir() }

    assert.deepEqual(await failureOf(run()), {
      reason: 'spawn-failed',
      failureReason: 'binary-not-found',
      retryAt: undefined,
    })
  })

  test('fails a claude that exits before it reads a long prompt as error, with no crash', async () => {
    const error = await new ClaudeCliBackend({ ...CLAUDE_CLI_DEFAULTS, binary: 'true' })
      .run({ prompt: 'x'.repeat(1 << 20), cwd: makeTempDir() })
      .catch((caught: unknown) => caught)

    assert.ok(error instanceof BackendError)
    assert.equal(error.reason, 'error')
  })

  test('names a start in another permission mode permission-mode-mismatch, from the permissionMode of init', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: withInit({ permissionMode: 'default' }), FAKE_CLAUDE_KEEP_MODE: '1' })

    assert.deepEqual(await failureOf(run()), {
      reason: 'spawn-failed',
      failureReason: 'permission-mode-mismatch',
      retryAt: undefined,
    })
  })

  for (const [fixture, message] of [
    ['not-logged-in.jsonl', /^claude -p is not authenticated: Not logged in · Please run \/login$/],
    ['invalid-api-key.jsonl', /^claude -p is not authenticated: Invalid API key · Fix external API key$/],
  ] as const) {
    test(`names the recorded ${fixture} not-authenticated, from the authentication_failed of the assistant message, and fails the run`, async () => {
      useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture(fixture), FAKE_CLAUDE_EXIT_CODE: '1', FAKE_CLAUDE_KEEP_MODE: '1' })

      await rejectsWith(run(), 'spawn-failed', message)
      assert.deepEqual(await failureOf(run()), {
        reason: 'spawn-failed',
        failureReason: 'not-authenticated',
        retryAt: undefined,
      })
    })
  }

  test('names a claude with no session that started in another mode not-authenticated, still stopping it on its init', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: claudeFixture('not-logged-in-auto-disabled.jsonl'),
      FAKE_CLAUDE_EXIT_CODE: '1',
      FAKE_CLAUDE_KEEP_MODE: '1',
      FAKE_CLAUDE_HOLD_MS: '10000',
    })
    const startedAt = Date.now()

    const error = await withMode('auto')
      .run({ prompt: 'hola', cwd: makeTempDir() })
      .catch((caught: unknown) => caught)

    assert.ok(error instanceof BackendError)
    assert.deepEqual(
      [error.reason, error.details.failureReason, error.details.effectivePermissionMode, error.message],
      [
        'spawn-failed',
        'not-authenticated',
        'default',
        'claude -p is not authenticated: Not logged in · Please run /login',
      ],
    )
    assert.ok(Date.now() - startedAt < 5000)
    assert.equal(isAlive(fake.calls()[0].pid), false)
  })

  const withAuthenticationFailure = (assistant: Record<string, unknown>, result: Record<string, unknown>) => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const lines = recordedEvents('not-logged-in.jsonl').map((event) =>
      JSON.stringify({ ...event, ...(event.type === 'assistant' ? assistant : event.type === 'result' ? result : {}) }),
    )
    writeFileSync(path, `${lines.join('\n')}\n`)
    return path
  }

  const withTwoResults = (first: Record<string, unknown>, last: Record<string, unknown>) => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const lines = recordedEvents('text-success.jsonl').flatMap((event) =>
      event.type === 'result'
        ? [
            { ...event, ...first },
            { ...event, ...last },
          ]
        : [event],
    )
    writeFileSync(path, `${lines.map((event) => JSON.stringify(event)).join('\n')}\n`)
    return path
  }

  test('takes the failure from the last result, not from the result of a turn the agent went on after', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withTwoResults(
        { is_error: true, terminal_reason: 'api_error', api_error_status: 500, result: 'first turn' },
        {},
      ),
    })
    assert.equal((await run()).output, 'pong')

    useFake({
      FAKE_CLAUDE_FIXTURE: withTwoResults(
        {},
        { is_error: true, terminal_reason: 'api_error', api_error_status: 401, result: 'last turn' },
      ),
      FAKE_CLAUDE_EXIT_CODE: '1',
    })
    await rejectsWith(run(), 'spawn-failed', /^claude -p is not authenticated: last turn$/)
  })

  test('keeps permission-mode-mismatch for a claude in another mode whose authentication_failed has an HTTP 403', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withAuthenticationFailure({ api_error_status: 403 }, { api_error_status: 403 }),
      FAKE_CLAUDE_EXIT_CODE: '1',
      FAKE_CLAUDE_KEEP_MODE: '1',
    })

    assert.equal(
      (await failureOf(withMode('auto').run({ prompt: 'hola', cwd: makeTempDir() }))).failureReason,
      'permission-mode-mismatch',
    )
  })

  test('names an authentication_failed with an HTTP 403 api-error, which does not fail the run', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withAuthenticationFailure({ api_error_status: 403 }, { api_error_status: 403 }),
      FAKE_CLAUDE_EXIT_CODE: '1',
    })

    assert.deepEqual(await failureOf(run()), { reason: 'error', failureReason: 'api-error', retryAt: undefined })
  })

  test('leaves out the authentication_failed of a subagent', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withAuthenticationFailure(
        { parent_tool_use_id: 'toolu_1' },
        { terminal_reason: 'completed' },
      ),
      FAKE_CLAUDE_EXIT_CODE: '1',
    })

    assert.deepEqual(await failureOf(run()), { reason: 'error', failureReason: 'unclassified', retryAt: undefined })
  })

  test('names a result with an HTTP 401 not-authenticated, also with no authentication_failed', async () => {
    useFake({
      FAKE_CLAUDE_FIXTURE: withResult({ is_error: true, terminal_reason: 'api_error', api_error_status: 401 }),
      FAKE_CLAUDE_EXIT_CODE: '1',
    })

    assert.equal((await failureOf(run())).failureReason, 'not-authenticated')
  })

  test('gives the usage limit the reset of its rejected window as retryAt, from the rate_limit_event', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('usage-limit.synthetic.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })

    assert.deepEqual(await failureOf(run()), {
      reason: 'usage-limit',
      failureReason: 'usage-limit',
      retryAt: new Date(1792962600 * 1000).toISOString(),
    })
  })

  test('takes the latest reset when several windows are rejected', async () => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const lines = recordedEvents('usage-limit.synthetic.jsonl').map((event) => {
      if (event.type !== 'rate_limit_event') return JSON.stringify(event)
      const seven = { ...event.rate_limit_info.unifiedWindows.seven_day, status: 'rejected' }
      const windows = { ...event.rate_limit_info.unifiedWindows, seven_day: seven }
      return JSON.stringify({ ...event, rate_limit_info: { ...event.rate_limit_info, unifiedWindows: windows } })
    })
    writeFileSync(path, `${lines.join('\n')}\n`)
    useFake({ FAKE_CLAUDE_FIXTURE: path, FAKE_CLAUDE_EXIT_CODE: '1' })

    assert.equal((await failureOf(run())).retryAt, new Date(1793217600 * 1000).toISOString())
  })

  test('gives no retryAt when the rejected rate_limit_event has no resetsAt', async () => {
    const path = join(makeTempDir(), 'claude.jsonl')
    const lines = recordedEvents('usage-limit.synthetic.jsonl').map((event) =>
      JSON.stringify(event.type === 'rate_limit_event' ? { ...event, rate_limit_info: { status: 'rejected' } } : event),
    )
    writeFileSync(path, `${lines.join('\n')}\n`)
    useFake({ FAKE_CLAUDE_FIXTURE: path, FAKE_CLAUDE_EXIT_CODE: '1' })

    assert.deepEqual(await failureOf(run()), {
      reason: 'usage-limit',
      failureReason: 'usage-limit',
      retryAt: undefined,
    })
  })

  test('names an API error claude -p gave up on api-error, from the terminal_reason of the result', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('unknown-model.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })

    assert.deepEqual(await failureOf(run()), { reason: 'error', failureReason: 'api-error', retryAt: undefined })
  })

  test('names a claude killed by a signal it did not get from perigee killed, and keeps its output', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_SIGNAL: 'SIGKILL' })
    const unclassifiedPath = join(makeTempDir(), 'unclassified', 'agent.jsonl')

    await rejectsWith(
      new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), unclassifiedPath }),
      'error',
      /^claude -p was killed by SIGKILL/,
    )
    assert.equal((await failureOf(run())).failureReason, 'killed')
    assert.equal(existsSync(unclassifiedPath), true)
  })

  test('names an exit it cannot classify unclassified', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('interrupted.jsonl'), FAKE_CLAUDE_EXIT_CODE: '1' })

    assert.deepEqual(await failureOf(run()), { reason: 'error', failureReason: 'unclassified', retryAt: undefined })
  })

  test('names a structured output that does not match the schema schema-mismatch', async () => {
    useFake({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-mismatch.jsonl') })
    const schema = { type: 'object', properties: { n: { type: 'integer', minimum: 5 } }, required: ['n'] }

    const failure = await failureOf(new ClaudeCliBackend().run({ prompt: 'hola', cwd: makeTempDir(), schema }))

    assert.equal(failure.failureReason, 'schema-mismatch')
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
