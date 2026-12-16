import assert from 'node:assert/strict'
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, delimiter, dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import { recordedTurn as agyTurn, FAKE_AGY, fakeAgy } from './fake-agy.ts'
import { claudeFixture, fakeClaude, makeTempDir, recordedEvents } from './fake-claude.ts'
import { CODEX_USAGE, codexTurn, FAKE_CODEX, fakeCodex } from './fake-codex.ts'
import { FAKE_OPENCODE, fakeOpencode, recordedTurn as opencodeRecorded, opencodeTurn } from './fake-opencode.ts'
import { git, withoutGit } from './git.ts'
import { deadPid, MAIN, prepareRun } from './prepared-runs.ts'

describe('testing fakes', () => {
  test('makeTempDir makes a realpath perigee- directory under the OS temp dir', () => {
    const dir = makeTempDir()
    assert.ok(existsSync(dir))
    assert.equal(dir, realpathSync(dir))
    assert.equal(dirname(dir), realpathSync(tmpdir()))
    assert.match(basename(dir), /^perigee-/)
  })

  test('fakeClaude drops the Anthropic keys, prepends test/fake-claude to PATH and applies the overrides', () => {
    const saved = { key: process.env.ANTHROPIC_API_KEY, token: process.env.ANTHROPIC_AUTH_TOKEN }
    process.env.ANTHROPIC_API_KEY = 'k'
    process.env.ANTHROPIC_AUTH_TOKEN = 't'
    try {
      const env: NodeJS.ProcessEnv = fakeClaude({ EXTRA: 'x' }).env
      assert.equal(env.ANTHROPIC_API_KEY, undefined)
      assert.equal(env.ANTHROPIC_AUTH_TOKEN, undefined)
      assert.match(env.PATH ?? '', new RegExp(`test[/\\\\]fake-claude${delimiter}`))
      assert.match(env.FAKE_CLAUDE_RECORD ?? '', /perigee-[^/]*[/\\]calls\.jsonl$/)
      assert.equal(env.EXTRA, 'x')
    } finally {
      if (saved.key === undefined) delete process.env.ANTHROPIC_API_KEY
      else process.env.ANTHROPIC_API_KEY = saved.key
      if (saved.token === undefined) delete process.env.ANTHROPIC_AUTH_TOKEN
      else process.env.ANTHROPIC_AUTH_TOKEN = saved.token
    }
  })

  test('fakeClaude calls() parses each record line and throws without a record file', () => {
    const { env, calls } = fakeClaude()
    assert.throws(() => calls())
    writeFileSync(env.FAKE_CLAUDE_RECORD as string, '{"argv":["-p"]}\n{"argv":[]}\n')
    assert.deepEqual(calls(), [{ argv: ['-p'] }, { argv: [] }])
  })

  test('claudeFixture and recordedEvents read test/fixtures/claude-cli', () => {
    assert.match(claudeFixture('text-success.jsonl'), /test[/\\]fixtures[/\\]claude-cli[/\\]text-success\.jsonl$/)
    const lines = readFileSync(claudeFixture('text-success.jsonl'), 'utf8').trim().split('\n')
    assert.deepEqual(
      recordedEvents('text-success.jsonl'),
      lines.map((line) => JSON.parse(line)),
    )
  })

  test('fakeCodex, fakeOpencode and fakeAgy write the turns and name the record, leaving PATH alone', () => {
    for (const [fake, prefix] of [
      [fakeCodex, 'CODEX'],
      [fakeOpencode, 'OPENCODE'],
      [fakeAgy, 'AGY'],
    ] as const) {
      const env: NodeJS.ProcessEnv = fake([{ exitCode: 3 }] as never).env
      const turns = env[`FAKE_${prefix}_TURNS`] as string
      assert.deepEqual(JSON.parse(readFileSync(turns, 'utf8')), [{ exitCode: 3 }])
      assert.equal(env[`FAKE_${prefix}_RECORD`], join(dirname(turns), 'calls.jsonl'))
      assert.equal(env.PATH, process.env.PATH)
    }
    assert.match(FAKE_CODEX, /test[/\\]fake-codex[/\\]codex$/)
    assert.match(FAKE_OPENCODE, /test[/\\]fake-opencode[/\\]opencode$/)
    assert.match(FAKE_AGY, /test[/\\]fake-agy[/\\]agy$/)
  })

  test('fakeAgy calls() is empty without a record file and skips blank lines; fakeCodex and fakeOpencode throw', () => {
    const agy = fakeAgy([])
    assert.deepEqual(agy.calls(), [])
    writeFileSync(agy.env.FAKE_AGY_RECORD, '{"argv":[]}\n\n{"argv":["x"]}\n')
    assert.deepEqual(agy.calls(), [{ argv: [] }, { argv: ['x'] }])
    assert.throws(() => fakeCodex([]).calls())
    assert.throws(() => fakeOpencode([]).calls())
  })

  test('codexTurn builds the codex events of one turn', () => {
    assert.deepEqual(CODEX_USAGE, {
      input_tokens: 10,
      cached_input_tokens: 0,
      cache_write_input_tokens: 0,
      output_tokens: 2,
    })
    assert.deepEqual(codexTurn('th', 'hi', CODEX_USAGE, ['command_execution', 'file_change']).events, [
      { type: 'thread.started', thread_id: 'th' },
      { type: 'turn.started' },
      { type: 'item.completed', item: { id: 'item_1', type: 'command_execution' } },
      { type: 'item.completed', item: { id: 'item_2', type: 'file_change' } },
      { type: 'item.completed', item: { id: 'item_0', type: 'agent_message', text: 'hi' } },
      { type: 'turn.completed', usage: CODEX_USAGE },
    ])
  })

  test('opencodeTurn builds step_start, text and step_finish for the session', () => {
    const tokens = { input: 10, output: 2, reasoning: 0, cache: { read: 0, write: 0 } }
    assert.deepEqual(opencodeTurn('s1', 'hola').events, [
      { type: 'step_start', sessionID: 's1', part: { type: 'step-start' } },
      { type: 'text', sessionID: 's1', part: { type: 'text', text: 'hola' } },
      { type: 'step_finish', sessionID: 's1', part: { type: 'step-finish', reason: 'stop', cost: 0, tokens } },
    ])
  })

  test('recordedTurn reads the opencode and agy recordings, with the agy stderr, and the exit code', () => {
    const fixtures = join(dirname(FAKE_AGY), '..', 'fixtures')
    assert.deepEqual(opencodeRecorded('invalid-key', 1), {
      lines: readFileSync(join(fixtures, 'opencode-cli', 'invalid-key.jsonl'), 'utf8'),
      exitCode: 1,
    })
    assert.deepEqual(agyTurn('text'), {
      lines: readFileSync(join(fixtures, 'antigravity-cli', 'text.jsonl'), 'utf8'),
      stderr: readFileSync(join(fixtures, 'antigravity-cli', 'text.stderr'), 'utf8'),
      exitCode: 0,
    })
  })

  test('withoutGit drops every GIT_ variable and git runs with the fixed identity', () => {
    assert.deepEqual(withoutGit({ GIT_DIR: '/x', GIT_WORK_TREE: '/y', HOME: '/h' }), { HOME: '/h' })
    const repo = makeTempDir()
    git(repo, 'init', '-q')
    assert.equal(git(repo, 'config', 'user.name'), 't\n')
    assert.equal(git(repo, 'config', 'user.email'), 't@t\n')
    assert.equal(git(repo, 'config', 'core.hooksPath'), '/dev/null\n')
  })

  test('prepareRun writes run.json and a numbered journal, and returns the run directory', () => {
    const stateDir = makeTempDir()
    const runDir = prepareRun(stateDir, { runId: 'r1', pid: 42, events: [{ type: 'a' }, { type: 'b', seq: 9 }] })
    assert.equal(runDir, join(stateDir, 'runs', 'r1'))
    assert.deepEqual(JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')), {
      runId: 'r1',
      workflow: 'wf',
      repo: '/repo',
      pid: 42,
      startedAt: '2026-10-25T10:00:00.000Z',
    })
    const at = '2026-10-25T10:00:00.000Z'
    assert.equal(
      readFileSync(join(runDir, 'journal.jsonl'), 'utf8'),
      `${JSON.stringify({ seq: 1, at, type: 'a' })}\n${JSON.stringify({ seq: 9, at, type: 'b' })}\n`,
    )
  })

  test('deadPid is the pid of a process that has exited, and MAIN is src/cli/main.ts', () => {
    assert.throws(() => process.kill(deadPid(), 0))
    assert.match(MAIN, /src[/\\]cli[/\\]main\.ts$/)
  })
})
