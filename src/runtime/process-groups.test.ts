import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { type Backend, NO_TOKENS } from '../backends/backend.ts'
import { loadWorkflow } from '../loader/load-workflow.ts'
import { executeRun, resumeRun } from './execute-run.ts'
import {
  cleanupRunProcessGroups,
  groupAlive,
  killProcessGroups,
  pidAlive,
  readProcessGroups,
  recordProcessGroup,
  stopProcess,
} from './process-groups.ts'

const makeDir = () => mkdtempSync(join(tmpdir(), 'perigee-pg-'))

const noopBackend: Backend = {
  name: 'noop',
  maxConcurrency: 4,
  run: async () => ({ output: 'ok', usage: { ...NO_TOKENS, turns: 1, toolCalls: {}, models: {} } }),
}

const waitForFile = async (path: string, expected?: string) => {
  for (let i = 0; i < 100; i++) {
    try {
      const content = readFileSync(path, 'utf8').trim()
      if (content !== '' && (expected === undefined || content === expected)) return content
    } catch {
      // Not written yet.
    }
    await sleep(20)
  }
  throw new Error(`timed out waiting for ${path}`)
}

describe('process-groups', () => {
  test('kills a process group ignoring SIGTERM via SIGKILL escalation', async (t) => {
    const dir = makeDir()
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const ready = join(dir, 'ready')
    const sawTerm = join(dir, 'saw-term')
    const script = [
      "const fs = require('node:fs');",
      `process.on('SIGTERM', () => fs.writeFileSync(${JSON.stringify(sawTerm)}, 'term'));`,
      `fs.writeFileSync(${JSON.stringify(ready)}, 'ready');`,
      'setInterval(() => {}, 1000);',
    ].join(' ')
    const child = spawn(process.execPath, ['-e', script], { cwd: dir, detached: true, stdio: 'ignore' })
    child.unref()
    const pid = Number(child.pid)
    t.after(() => {
      try {
        process.kill(-pid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })
    await waitForFile(ready, 'ready')

    recordProcessGroup(dir, pid)
    assert.equal(readProcessGroups(dir).length, 1)

    await cleanupRunProcessGroups(dir, { graceMs: 200, pollMs: 25 })
    assert.equal(readFileSync(sawTerm, 'utf8'), 'term')
    assert.equal(groupAlive(pid), false)
  })

  test('does not signal a reused pid whose start time no longer matches', async (t) => {
    const dir = makeDir()
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      cwd: dir,
      detached: true,
      stdio: 'ignore',
    })
    child.unref()
    const pid = Number(child.pid)
    t.after(() => {
      try {
        process.kill(-pid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })

    await killProcessGroups([{ pgid: pid, startedAt: 'Thu Jan  1 00:00:00 1970' }], { graceMs: 100, pollMs: 20 })
    assert.equal(pidAlive(pid), true)
  })

  test('stopProcess escalates SIGTERM to SIGKILL when a process ignores SIGTERM', async (t) => {
    const dir = makeDir()
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const ready = join(dir, 'ready')
    const script = [
      "const fs = require('node:fs');",
      "process.on('SIGTERM', () => {});",
      `fs.writeFileSync(${JSON.stringify(ready)}, 'ready');`,
      'setInterval(() => {}, 1000);',
    ].join(' ')
    const child = spawn(process.execPath, ['-e', script], { cwd: dir, detached: true, stdio: 'ignore' })
    child.unref()
    const pid = Number(child.pid)
    t.after(() => {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })
    await waitForFile(ready, 'ready')

    await stopProcess(pid, { graceMs: 250, pollMs: 25 })
    assert.equal(pidAlive(pid), false)
  })

  test('stopProcess does not signal a reused pid whose start time no longer matches', async (t) => {
    const dir = makeDir()
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      cwd: dir,
      detached: true,
      stdio: 'ignore',
    })
    child.unref()
    const pid = Number(child.pid)
    t.after(() => {
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })

    await stopProcess(pid, { startedAt: 'Thu Jan  1 00:00:00 1970', graceMs: 100, pollMs: 20 })
    assert.equal(pidAlive(pid), true)
  })

  test('executeRun cleans up background processes left by an exec block when the workflow ends', async (t) => {
    const root = makeDir()
    const stateDir = join(root, 'state')
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const wfFile = join(root, 'wf.mjs')
    const pidFile = join(root, 'bg.pid')
    writeFileSync(
      wfFile,
      `export const meta = { name: 'bg-clean', description: 'test cleanup' }
await agent(\`Start server
\\\`\\\`\\\`sh
sleep 60 &
echo $! > ${pidFile}
echo started
\\\`\\\`\\\`\`, { label: 'start' })
return 'done'
`,
    )
    const workflow = await loadWorkflow(wfFile)
    const routes = { path: '<test>', sections: { '*': [{ match: { label: 'start' }, exec: true as const }] } }
    await executeRun(workflow, {
      backend: noopBackend,
      cwd: root,
      stateDir,
      routes,
    })

    const bgPid = Number(readFileSync(pidFile, 'utf8').trim())
    assert.ok(bgPid > 0)
    assert.equal(pidAlive(bgPid), false)
  })

  test('executeRun cleans up background processes left by an exec block when the workflow fails', async (t) => {
    const root = makeDir()
    const stateDir = join(root, 'state')
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const wfFile = join(root, 'wf.mjs')
    const pidFile = join(root, 'bg-fail.pid')
    writeFileSync(
      wfFile,
      `export const meta = { name: 'bg-fail', description: 'test failure cleanup' }
await agent(\`Start server
\\\`\\\`\\\`sh
sleep 60 &
echo $! > ${pidFile}
echo started
\\\`\\\`\\\`\`, { label: 'start' })
throw new Error('boom')
`,
    )
    const workflow = await loadWorkflow(wfFile)
    const routes = { path: '<test>', sections: { '*': [{ match: { label: 'start' }, exec: true as const }] } }
    await assert.rejects(executeRun(workflow, { backend: noopBackend, cwd: root, stateDir, routes }), /boom/)

    const bgPid = Number(readFileSync(pidFile, 'utf8').trim())
    assert.ok(bgPid > 0)
    assert.equal(pidAlive(bgPid), false)
  })

  test('resumeRun cleans up process groups recorded before resume', async (t) => {
    const root = makeDir()
    const stateDir = join(root, 'state')
    t.after(() => rmSync(root, { recursive: true, force: true }))
    const wfFile = join(root, 'wf.mjs')
    const pidFile = join(root, 'bg-resume.pid')
    const failOnce = join(root, 'fail-once')
    writeFileSync(failOnce, '1')
    writeFileSync(
      wfFile,
      `export const meta = { name: 'bg-resume', description: 'test resume cleanup' }
await agent(\`Start server
\\\`\\\`\\\`sh
sleep 60 &
echo $! > ${pidFile}
echo started
\\\`\\\`\\\`\`, { label: 'start' })
const check = await agent(\`Check
\\\`\\\`\\\`sh
if [ -f ${failOnce} ]; then rm ${failOnce}; exit 1; fi
echo ok
\\\`\\\`\\\`\`, { label: 'check' })
if (check === null) throw new Error('failed first time')
return 'done'
`,
    )
    const workflow = await loadWorkflow(wfFile)
    const routes = {
      path: '<test>',
      sections: {
        '*': [
          { match: { label: 'start' }, exec: true as const },
          { match: { label: 'check' }, exec: true as const },
        ],
      },
    }
    await assert.rejects(
      executeRun(workflow, { backend: noopBackend, cwd: root, stateDir, routes, runId: 'run-resume-1' }),
    )
    const firstPid = Number(readFileSync(pidFile, 'utf8').trim())
    assert.equal(pidAlive(firstPid), false)

    // Simulate a lingering process group recorded from before resume.
    const linger = spawn('sleep', ['60'], { cwd: root, detached: true, stdio: 'ignore' })
    linger.unref()
    const lingerPid = Number(linger.pid)
    t.after(() => {
      try {
        process.kill(-lingerPid, 'SIGKILL')
      } catch {
        // Already dead.
      }
    })
    recordProcessGroup(join(stateDir, 'runs', 'run-resume-1'), lingerPid)
    assert.equal(pidAlive(lingerPid), true)

    await resumeRun('run-resume-1', {
      backend: noopBackend,
      stateDir,
      routes,
      warn: () => {},
    })
    assert.equal(pidAlive(lingerPid), false)
  })
})
