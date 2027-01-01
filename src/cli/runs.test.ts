import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { deadPid, MAIN, prepareRun } from '../testing/prepared-runs.ts'
import { runStates } from './__cases__/run-states.cases.ts'

const perigeeRuns = (stateDir: string) => {
  const child = spawnSync(process.execPath, [MAIN, 'runs'], {
    env: { ...process.env, PERIGEE_HOME: stateDir },
    encoding: 'utf8',
  })
  assert.equal(child.status, 0, child.stderr)
  const [header, ...rows] = child.stdout.trimEnd().split('\n')
  return { header: header.split(/ {2,}/), rows: rows.map((row) => row.split(/ {2,}/)) }
}

describe('perigee runs', () => {
  for (const c of runStates.cases) {
    test(`${c.id}: pid alive ${c.pidAlive}, journal closed ${c.journalClosed} with ${c.closeReason} shows ${c.state}`, () => {
      const stateDir = makeTempDir()
      const closing = c.journalClosed ? [{ type: 'run-end', status: c.closeReason }] : []
      prepareRun(stateDir, {
        runId: 'wf-1',
        pid: c.pidAlive ? process.pid : deadPid(),
        events: [{ type: 'run-start', runId: 'wf-1' }, ...closing],
      })

      const { rows } = perigeeRuns(stateDir)

      assert.equal(rows.length, 1)
      assert.equal(rows[0][3], c.state)
    })
  }

  test('lists runId, workflow, repo, state and start date of every run, oldest first', () => {
    const stateDir = makeTempDir()
    prepareRun(stateDir, {
      runId: 'later-1',
      workflow: 'later',
      repo: '/repos/b',
      startedAt: '2026-10-25T11:00:00.000Z',
      pid: process.pid,
      events: [{ type: 'run-start', runId: 'later-1' }],
    })
    prepareRun(stateDir, {
      runId: 'earlier-1',
      workflow: 'earlier',
      repo: '/repos/a',
      startedAt: '2026-10-25T10:00:00.000Z',
      pid: deadPid(),
      events: [
        { type: 'run-start', runId: 'earlier-1' },
        { type: 'run-end', status: 'failed' },
      ],
    })

    const { header, rows } = perigeeRuns(stateDir)

    assert.deepEqual(header, ['RUN', 'WORKFLOW', 'REPO', 'STATE', 'STARTED'])
    assert.deepEqual(rows, [
      ['earlier-1', 'earlier', '/repos/a', 'failed', '2026-10-25T10:00:00.000Z'],
      ['later-1', 'later', '/repos/b', 'running', '2026-10-25T11:00:00.000Z'],
    ])
  })

  test('shows a resumed run as running until its new run-end', () => {
    const stateDir = makeTempDir()
    const resumed = [
      { type: 'run-start', runId: 'wf-1' },
      { type: 'run-end', status: 'failed' },
      { type: 'run-resume', runId: 'wf-1' },
    ]
    const runDir = prepareRun(stateDir, { runId: 'wf-1', pid: process.pid, events: resumed })

    assert.equal(perigeeRuns(stateDir).rows[0][3], 'running')
    appendFileSync(
      join(runDir, 'journal.jsonl'),
      `${JSON.stringify({ seq: 4, type: 'run-end', status: 'completed' })}\n`,
    )
    assert.equal(perigeeRuns(stateDir).rows[0][3], 'completed')
  })

  test('prints only the header when there are no runs', () => {
    assert.deepEqual(perigeeRuns(makeTempDir()).rows, [])
  })

  test('skips a run directory that has no journal', () => {
    const stateDir = makeTempDir()
    mkdirSync(join(stateDir, 'runs', 'stray-1'), { recursive: true })
    prepareRun(stateDir, { runId: 'wf-1', pid: process.pid, events: [{ type: 'run-start', runId: 'wf-1' }] })

    assert.deepEqual(
      perigeeRuns(stateDir).rows.map((row) => row[0]),
      ['wf-1'],
    )
  })
})
