import assert from 'node:assert/strict'
import { type ChildProcess, spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout } from 'node:timers/promises'
import { readJournal } from '../journal/run-directory.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { withoutGit } from '../testing/git.ts'
import { deadPid, MAIN, prepareRun } from '../testing/prepared-runs.ts'
import { pidAlive } from './runs.ts'

const SCRIPT = `export const meta = { name: 'stop', description: 'workflow de prueba' }
try {
  await parallel([() => agent('a', { label: 'lento-1' }), () => agent('b', { label: 'lento-2' })])
} finally {
  log('liberado')
  await agent('c', { label: 'limpieza' })
}
`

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

const perigee = (stateDir: string, ...args: string[]) =>
  spawnSync(process.execPath, [MAIN, ...args], {
    env: { ...withoutGit(process.env), PERIGEE_HOME: stateDir },
    encoding: 'utf8',
  })

describe('perigee stop', () => {
  test('stops a detached run on claude -p: cancels its agents, runs its finally blocks and leaves no claude alive', async (t) => {
    const repo = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), SCRIPT)
    const stateDir = makeTempDir()
    const fake = fakeClaude({ PERIGEE_HOME: stateDir, FAKE_CLAUDE_DELAY_MS: '30000' })
    const recorded = () => (existsSync(fake.env.FAKE_CLAUDE_RECORD) ? fake.calls() : [])
    const parent = spawn(process.execPath, [MAIN, 'run', './wf.mjs'], { cwd: repo, env: withoutGit(fake.env) })
    const parentExit = exited(parent)
    let runId = ''
    parent.stdout.on('data', (chunk: Buffer) => {
      runId ||= chunk.toString().split('\n')[0]
    })
    t.after(() => {
      const runner = JSON.parse(readFileSync(join(stateDir, 'runs', runId, 'run.json'), 'utf8')).pid
      for (const pid of [runner, ...recorded().map((call) => call.pid)]) if (pidAlive(pid)) process.kill(pid, 'SIGKILL')
    })
    await until(() => recorded().length === 2)

    const stop = perigee(stateDir, 'stop', runId)

    assert.equal(stop.stdout, `run ${runId} stopped\n`)
    assert.equal(stop.status, 0)
    const journal = readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))
    const end = (label: string) => journal.find((event) => event.type === 'agent-end' && event.label === label)
    assert.deepEqual(
      ['lento-1', 'lento-2', 'limpieza'].map((label) => [end(label)?.output, end(label)?.reason]),
      [
        [null, 'cancelled'],
        [null, 'cancelled'],
        [null, 'cancelled'],
      ],
    )
    assert.ok(journal.some((event) => event.type === 'log' && event.message === 'liberado'))
    assert.deepEqual([journal.at(-1)?.type, journal.at(-1)?.status], ['run-end', 'stopped'])
    assert.equal(recorded().length, 2)
    const row = perigee(stateDir, 'runs')
      .stdout.split('\n')
      .find((line) => line.startsWith(`${runId} `))
    assert.equal(row?.split(/ {2,}/)[3], 'stopped')
    await until(() => recorded().every((call) => !pidAlive(call.pid)))
    const { stdout } = await parentExit
    assert.equal(stdout.trimEnd().split('\n').at(-1), 'run-end stopped')
  })

  test('leaves a finished run untouched, says it was already closed and exits 0', () => {
    const stateDir = makeTempDir()
    const runDir = prepareRun(stateDir, {
      runId: 'wf-1',
      pid: deadPid(),
      events: [
        { type: 'run-start', runId: 'wf-1' },
        { type: 'run-end', status: 'completed', result: 'pong' },
      ],
    })
    const files = () => ['run.json', 'journal.jsonl'].map((name) => readFileSync(join(runDir, name), 'utf8'))
    const before = files()

    const stop = perigee(stateDir, 'stop', 'wf-1')

    assert.equal(stop.stdout, 'run wf-1 is already completed\n')
    assert.equal(stop.status, 0)
    assert.deepEqual(files(), before)
  })
})
