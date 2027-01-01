import assert from 'node:assert/strict'
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { appendFileSync, chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, type TestContext, test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { readJournal } from '../journal/run-directory.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { deadPid, MAIN, prepareRun } from '../testing/prepared-runs.ts'
import { pidAlive } from './runs.ts'
import { renderLine, watchRun } from './watch.ts'

const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fake-claude/claude', import.meta.url))
const SCRIPT =
  "export const meta = { name: 'wf', description: 'workflow de prueba' }\n" +
  "phase('A'); log('hola'); const reply = await agent('x', { label: 'uno' }); phase('B'); return reply\n"

const FINISHED_EVENTS = [
  { type: 'run-start', runId: 'wf-1' },
  { type: 'phase', title: 'A' },
  { type: 'log', message: 'hola' },
  { type: 'agent-start', agentId: 'agent-1', label: 'uno' },
  {
    type: 'agent-end',
    agentId: 'agent-1',
    label: 'uno',
    output: 'pong',
    inputTokens: 11,
    outputTokens: 22,
    cacheReadTokens: 33,
    cacheWriteTokens: 44,
    costUsd: 0.0125,
    turns: 2,
    toolCalls: {},
    models: {},
    durationMs: 1500,
  },
  { type: 'agent-start', agentId: 'agent-2' },
  { type: 'agent-end', agentId: 'agent-2', output: null, reason: 'error', durationMs: 300 },
  { type: 'agent-start', agentId: 'agent-3', label: 'tres' },
  { type: 'agent-end', agentId: 'agent-3', label: 'tres', output: 'pong', cached: true },
  { type: 'run-end', status: 'completed', result: 'pong' },
]

const until = async (condition: () => boolean) => {
  for (let tries = 0; !condition(); tries++) {
    if (tries > 300) throw new Error('timed out')
    await setTimeout(20)
  }
}

const exited = (child: ChildProcess) =>
  new Promise<{ stdout: string; code: number | null }>((resolve) => {
    let stdout = ''
    child.stdout?.setEncoding('utf8').on('data', (chunk: string) => {
      stdout += chunk
    })
    child.on('close', (code) => resolve({ stdout, code }))
  })

const journalOf = (runDir: string) =>
  existsSync(join(runDir, 'journal.jsonl')) ? readJournal(join(runDir, 'journal.jsonl')) : []

const startGatedRun = async (t: TestContext) => {
  const repo = makeTempDir()
  writeFileSync(join(repo, 'wf.mjs'), SCRIPT)
  const bin = makeTempDir()
  const gate = join(bin, 'gate')
  writeFileSync(
    join(bin, 'claude'),
    `#!/bin/sh\nwhile [ ! -e '${gate}' ]; do sleep 0.02; done\nexec '${FAKE_CLAUDE}' "$@"\n`,
  )
  chmodSync(join(bin, 'claude'), 0o755)
  const stateDir = makeTempDir()
  const fake = fakeClaude({ PERIGEE_HOME: stateDir })
  const env = { ...fake.env, PATH: `${bin}:${fake.env.PATH}` }
  const parent = spawn(process.execPath, [MAIN, 'run', './wf.mjs'], { cwd: repo, env, detached: true })
  const parentExit = exited(parent)
  let firstLine = ''
  parent.stdout.on('data', (chunk: Buffer) => {
    firstLine ||= chunk.toString().split('\n')[0]
  })
  await until(() => firstLine !== '')
  const runDir = join(stateDir, 'runs', firstLine)
  await until(() => journalOf(runDir).some((event) => event.type === 'agent-start'))
  const pid = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8')).pid
  const release = () => writeFileSync(gate, '')
  t.after(() => {
    release()
    if (pidAlive(pid)) process.kill(pid)
  })
  return { runId: firstLine, runDir, stateDir, pid, parent, parentExit, release }
}

const perigeeWatch = (stateDir: string, runId: string) =>
  spawn(process.execPath, [MAIN, 'watch', runId], { env: { ...process.env, PERIGEE_HOME: stateDir } })

describe('perigee run', () => {
  test('keeps the run alive after Ctrl+C on the view and the workflow ends with run-end', async (t) => {
    const run = await startGatedRun(t)

    process.kill(-Number(run.parent.pid), 'SIGINT')
    await run.parentExit
    assert.ok(pidAlive(run.pid))
    run.release()

    await until(() => journalOf(run.runDir).at(-1)?.type === 'run-end')
    assert.equal(journalOf(run.runDir).at(-1)?.status, 'completed')
  })

  test('prints the runId, follows the run until run-end and exits 0', async (t) => {
    const run = await startGatedRun(t)

    run.release()
    const { stdout, code } = await run.parentExit

    const lines = stdout.trimEnd().split('\n')
    assert.equal(lines[0], run.runId)
    assert.equal(lines[1], `run-start ${run.runId}`)
    assert.equal(lines.at(-1), 'run-end completed  pong')
    assert.equal(code, 0)
  })
  test('hands --args and --budget to the detached run', async () => {
    const repo = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), `${SCRIPT.split('\n')[0]}\nreturn args.n * budget.total\n`)

    const child = spawn(process.execPath, [MAIN, 'run', './wf.mjs', '--args', '{"n":3}', '--budget', '2k'], {
      cwd: repo,
      env: { ...process.env, PERIGEE_HOME: makeTempDir() },
    })
    const { stdout, code } = await exited(child)

    assert.equal(stdout.trimEnd().split('\n').at(-1), 'run-end completed  6000')
    assert.equal(code, 0)
  })

  test('hands --setting-sources and --language to the detached run', async () => {
    const repo = makeTempDir()
    const stateDir = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), `${SCRIPT.split('\n')[0]}\nreturn 1\n`)

    const flags = ['--setting-sources', 'project,local', '--language', 'English']
    const child = spawn(process.execPath, [MAIN, 'run', './wf.mjs', ...flags], {
      cwd: repo,
      env: { ...process.env, PERIGEE_HOME: stateDir },
    })
    const { stdout, code } = await exited(child)

    assert.equal(code, 0)
    const runId = stdout.split('\n')[0]
    const run = JSON.parse(readFileSync(join(stateDir, 'runs', runId, 'run.json'), 'utf8'))
    assert.deepEqual(run.effectiveConfig.backends['claude-cli'].settingSources, ['project', 'local'])
    assert.equal(run.effectiveConfig.backends['claude-cli'].language, 'English')
  })

  test('leaves the --budget of a detached run in its run-start', async () => {
    const repo = makeTempDir()
    const stateDir = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), SCRIPT)

    const child = spawn(process.execPath, [MAIN, 'run', './wf.mjs', '--budget', '1200'], {
      cwd: repo,
      env: fakeClaude({ PERIGEE_HOME: stateDir }).env,
    })
    const { stdout } = await exited(child)

    const runId = stdout.split('\n')[0]
    assert.equal(journalOf(join(stateDir, 'runs', runId))[0].budget, 1200)
  })

  test('hands --permission-mode and --disallowed-tools to the detached run', async () => {
    const repo = makeTempDir()
    const stateDir = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), SCRIPT)

    const child = spawn(
      process.execPath,
      [
        MAIN,
        'run',
        './wf.mjs',
        '--permission-mode',
        'auto',
        '--disallowed-tools',
        'Bash(gh pr merge*)',
        '--disallowed-tools',
        'Bash(git push* -f*)',
      ],
      { cwd: repo, env: fakeClaude({ PERIGEE_HOME: stateDir }).env },
    )
    const { stdout } = await exited(child)

    const runId = stdout.split('\n')[0]
    const claude = JSON.parse(readFileSync(join(stateDir, 'runs', runId, 'run.json'), 'utf8')).effectiveConfig.backends[
      'claude-cli'
    ]
    assert.equal(claude.permissionMode, 'auto')
    assert.deepEqual(claude.disallowedTools.slice(-2), ['Bash(gh pr merge*)', 'Bash(git push* -f*)'])
  })

  test('rejects a malformed --budget before detaching', () => {
    const stateDir = makeTempDir()
    const repo = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), SCRIPT)

    const child = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--budget', 'mucho'], {
      cwd: repo,
      env: { ...process.env, PERIGEE_HOME: stateDir },
      encoding: 'utf8',
    })

    assert.match(child.stderr, /--budget expects/)
    assert.equal(child.status, 1)
    assert.ok(!existsSync(join(stateDir, 'runs')))
  })
})

describe('perigee watch', () => {
  test('shows the same events to two watchers of the same run', async (t) => {
    const run = await startGatedRun(t)
    const first = exited(perigeeWatch(run.stateDir, run.runId))
    const second = exited(perigeeWatch(run.stateDir, run.runId))

    run.release()
    const [a, b] = await Promise.all([first, second])

    assert.equal(a.stdout, b.stdout)
    assert.equal(a.stdout.trimEnd().split('\n').length, journalOf(run.runDir).length)
  })

  test('prints one plain line per event of a finished run, without terminal control sequences, and exits 0', () => {
    const stateDir = makeTempDir()
    prepareRun(stateDir, { runId: 'wf-1', pid: deadPid(), events: FINISHED_EVENTS })

    const child = spawnSync(process.execPath, [MAIN, 'watch', 'wf-1'], {
      env: { ...process.env, PERIGEE_HOME: stateDir },
      encoding: 'utf8',
    })

    assert.equal(
      child.stdout,
      [
        'run-start wf-1',
        'phase A',
        'log hola',
        'agent-start uno',
        'agent-end uno  ok  1.5s  11/22 tokens  cache 33/44  $0.0125',
        'agent-start agent-2',
        'agent-end agent-2  null (error)  0.3s',
        'agent-start tres',
        'agent-end tres  ok  cached',
        'run-end completed  pong',
        '',
      ].join('\n'),
    )
    assert.ok(!child.stdout.includes('\x1b'))
    assert.equal(child.status, 0)
  })

  test('shows the backend that an agent ran on when the journal records it, exec included', async () => {
    const events = [
      { type: 'run-start', runId: 'wf-1' },
      { type: 'agent-start', agentId: 'agent-1', label: 'test:unit', backend: 'exec' },
      {
        type: 'agent-end',
        agentId: 'agent-1',
        label: 'test:unit',
        backend: 'exec',
        output: '3 passed',
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        costUsd: 0,
        durationMs: 200,
      },
      { type: 'agent-start', agentId: 'agent-2', backend: 'codex-cli' },
      { type: 'agent-end', agentId: 'agent-2', backend: 'codex-cli', output: null, reason: 'error', durationMs: 300 },
      { type: 'run-end', status: 'completed', result: 'ok' },
    ]
    const runDir = prepareRun(makeTempDir(), { runId: 'wf-1', pid: deadPid(), events })
    const lines: string[] = []
    const writes: string[] = []

    await watchRun(runDir, { tty: false, write: (text) => lines.push(text) })
    await watchRun(runDir, { tty: true, write: (text) => writes.push(text) })

    assert.deepEqual(lines.join('').split('\n').slice(1, 5), [
      'agent-start test:unit  exec',
      'agent-end test:unit  exec  ok  0.2s  0/0 tokens  cache 0/0  $0.0000',
      'agent-start agent-2  codex-cli',
      'agent-end agent-2  codex-cli  null (error)  0.3s',
    ])
    assert.deepEqual(writes[0].split('\n').slice(1, 3), [
      '  ✓ test:unit  exec  ok  0.2s  0/0 tokens  cache 0/0  $0.0000',
      '  ✗ agent-2  codex-cli  null (error)  0.3s',
    ])
  })

  test('exits 1 when the run failed', () => {
    const stateDir = makeTempDir()
    const events = [
      { type: 'run-start', runId: 'wf-1' },
      { type: 'run-end', status: 'failed', error: 'Error: boom' },
    ]
    prepareRun(stateDir, { runId: 'wf-1', pid: deadPid(), events })

    const child = spawnSync(process.execPath, [MAIN, 'watch', 'wf-1'], {
      env: { ...process.env, PERIGEE_HOME: stateDir },
      encoding: 'utf8',
    })

    assert.equal(child.stdout, 'run-start wf-1\nrun-end failed  Error: boom\n')
    assert.equal(child.status, 1)
  })

  test('stops following an orphaned run and exits 1', () => {
    const stateDir = makeTempDir()
    prepareRun(stateDir, { runId: 'wf-1', pid: deadPid(), events: [{ type: 'run-start', runId: 'wf-1' }] })

    const child = spawnSync(process.execPath, [MAIN, 'watch', 'wf-1'], {
      env: { ...process.env, PERIGEE_HOME: stateDir },
      encoding: 'utf8',
    })

    assert.equal(child.status, 1)
  })

  test('fails on an unknown runId', () => {
    const child = spawnSync(process.execPath, [MAIN, 'watch', 'nope'], {
      env: { ...process.env, PERIGEE_HOME: makeTempDir() },
      encoding: 'utf8',
    })

    assert.match(child.stderr, /unknown run/)
    assert.equal(child.status, 1)
  })

  test('draws the full tree of phases, agents and logs of a finished run in a terminal', async () => {
    const runDir = prepareRun(makeTempDir(), { runId: 'wf-1', pid: deadPid(), events: FINISHED_EVENTS })
    const writes: string[] = []

    const state = await watchRun(runDir, { tty: true, write: (text) => writes.push(text) })

    assert.equal(state, 'completed')
    assert.deepEqual(writes, [
      [
        'wf-1  completed',
        'A',
        '  · hola',
        '  ✓ uno  ok  1.5s  11/22 tokens  cache 33/44  $0.0125',
        '  ✗ agent-2  null (error)  0.3s',
        '  ✓ tres  ok  cached',
        'run completed  pong',
        '',
      ].join('\n'),
    ])
  })

  test('redraws the tree in place while the run progresses in a terminal', async () => {
    const startedAt = new Date().toISOString()
    const runDir = prepareRun(makeTempDir(), {
      runId: 'wf-1',
      pid: process.pid,
      startedAt,
      events: [
        { type: 'run-start', runId: 'wf-1' },
        { type: 'agent-start', agentId: 'agent-1', label: 'uno' },
      ],
    })
    const writes: string[] = []
    const finish = [
      {
        seq: 3,
        at: startedAt,
        type: 'agent-end',
        agentId: 'agent-1',
        label: 'uno',
        output: 'ok',
        inputTokens: 1,
        outputTokens: 2,
        cacheReadTokens: 0,
        cacheWriteTokens: 5,
        costUsd: null,
        turns: null,
        toolCalls: {},
        models: {},
        durationMs: 100,
      },
      { seq: 4, at: startedAt, type: 'run-end', status: 'completed' },
    ]
    const write = (text: string) => {
      writes.push(text)
      if (writes.length === 1)
        appendFileSync(join(runDir, 'journal.jsonl'), finish.map((event) => `${JSON.stringify(event)}\n`).join(''))
    }

    await watchRun(runDir, { tty: true, write })

    assert.equal(writes.length, 2)
    assert.match(writes[0], /^wf-1 {2}running\n {2}… uno {2}running \d+\.\ds\n$/)
    assert.equal(writes[1], '\x1b[2F\x1b[Jwf-1  completed\n  ✓ uno  ok  0.1s  1/2 tokens  cache 0/5\nrun completed\n')
  })

  test('puts the finer failure reason of a failed agent next to its reason, when it says more', () => {
    const end = { type: 'agent-end', seq: 5, at: '', agentId: 'agent-2', output: null, durationMs: 300 }

    assert.deepEqual(
      [
        renderLine({ ...end, reason: 'spawn-failed', failureReason: 'binary-not-found' }),
        renderLine({ ...end, reason: 'timeout', failureReason: 'timeout' }),
      ],
      ['agent-end agent-2  null (spawn-failed: binary-not-found)  0.3s', 'agent-end agent-2  null (timeout)  0.3s'],
    )
  })

  test('ends a run-end line with the failure of the run and its failed agents', () => {
    const failure = { agentId: 'agent-2', phase: 'Build', reason: 'usage-limit', retryAt: '2026-11-27T19:00:00.000Z' }
    const end = { type: 'run-end', seq: 9, at: '', status: 'failed', error: 'Error: limit' }

    assert.deepEqual(
      [
        renderLine({ ...end, failure, agentFailures: [failure] }),
        renderLine({ ...end, failure: { reason: 'workflow-error' } }),
      ],
      [
        'run-end failed  Error: limit  failure: usage-limit (agent-2, phase Build, retry at 2026-11-27T19:00:00.000Z)  failed agents: agent-2 usage-limit',
        'run-end failed  Error: limit  failure: workflow-error',
      ],
    )
  })

  test('adds the denied tool uses of an agent to its usage, and nothing when it had none', () => {
    const end = { ...FINISHED_EVENTS[4], seq: 5, at: '' }

    assert.equal(
      renderLine({ ...end, permissionDenials: { Bash: 2, Write: 1 } }),
      'agent-end uno  ok  1.5s  11/22 tokens  cache 33/44  $0.0125  denied Bash:2 Write:1',
    )
    assert.equal(
      renderLine({ ...end, permissionDenials: {} }),
      'agent-end uno  ok  1.5s  11/22 tokens  cache 33/44  $0.0125',
    )
  })
})
