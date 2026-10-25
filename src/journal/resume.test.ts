import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { appendFileSync, chmodSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { describe, type TestContext, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { BackendError } from '../backends/backend.ts'
import { FakeBackend, type FakeResponder } from '../backends/fake-backend.ts'
import { pidAlive } from '../cli/runs.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { executeRun, resumeRun } from '../runtime/execute-run.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { git, withoutGit } from '../testing/git.ts'
import { resumeCache } from './__cases__/resume.cases.ts'
import { readJournal } from './run-directory.ts'

const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))
const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fake-claude/claude', import.meta.url))
const META = "export const meta = { name: 'resume', description: 'workflow de prueba' }\n"

const ignoreWarnings = () => {}

const journalOf = (stateDir: string, runId: string) => readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))

const afterResume = (stateDir: string, runId: string) => {
  const events = journalOf(stateDir, runId)
  return events.slice(events.findLastIndex((event) => event.type === 'run-resume'))
}

const startRun = (body: string, backend: FakeBackend) => {
  const stateDir = makeTempDir()
  const running = executeRun(parseWorkflow(META + body, '/repo/wf.mjs'), { backend, cwd: makeTempDir(), stateDir })
  return { stateDir, running }
}

const runToEnd = async (body: string, backend: FakeBackend) => {
  const { stateDir, running } = startRun(body, backend)
  const { runId } = await running
  return { stateDir, runId }
}

const killedAt = async (body: string, respond: FakeResponder, cutPrompt: string) => {
  const reached = Promise.withResolvers<void>()
  const backend = new FakeBackend((request) => {
    if (request.prompt !== cutPrompt) return respond(request)
    reached.resolve()
    return new Promise(() => {})
  })
  const { stateDir } = startRun(body, backend)
  await reached.promise
  const [runId] = readdirSync(join(stateDir, 'runs'))
  return { stateDir, runId }
}

const writeScript = (body: string) => {
  const path = join(makeTempDir(), 'wf-editado.mjs')
  writeFileSync(path, META + body)
  return path
}

describe('resume cache', () => {
  for (const c of resumeCache.cases) {
    test(`${c.id}: a ${c.previousOutcome ?? 'null'} call with prompt changed ${c.promptChanged} and model changed ${c.modelChanged} is cached ${c.cached}`, async () => {
      const original = await runToEnd(
        "return agent('p', { model: 'a' })",
        new FakeBackend(() => {
          if (c.previousOutcome === null) throw new BackendError('error', 'boom')
          return 'previo'
        }),
      )
      const prompt = c.promptChanged ? 'p2' : 'p'
      const model = c.modelChanged ? 'b' : 'a'
      const backend = new FakeBackend(() => 'nuevo')

      const { result } = await resumeRun(original.runId, {
        backend,
        stateDir: original.stateDir,
        scriptPath: writeScript(`return agent('${prompt}', { model: '${model}' })`),
        warn: ignoreWarnings,
      })

      const end = afterResume(original.stateDir, original.runId).find((event) => event.type === 'agent-end')
      assert.equal(end?.cached ?? false, c.cached)
      assert.equal(backend.requests.length, c.cached ? 0 : 1)
      assert.equal(result, c.cached ? 'previo' : 'nuevo')
    })
  }
})

describe('resumeRun', () => {
  test('pairs repeated calls by launch order, not by the order they finished', async () => {
    const body =
      "const twins = await parallel([() => agent('gemelo'), () => agent('gemelo')])\nreturn [...twins, await agent('cola')]"
    let twins = 0
    const original = await killedAt(
      body,
      async () => {
        twins++
        if (twins === 1) {
          await sleep(50)
          return 'r1'
        }
        return 'r2'
      },
      'cola',
    )
    const ends = journalOf(original.stateDir, original.runId).filter((event) => event.type === 'agent-end')
    assert.deepEqual(
      ends.map((event) => event.output),
      ['r2', 'r1'],
    )
    const backend = new FakeBackend(() => 'en vivo')

    const { result } = await resumeRun(original.runId, { backend, stateDir: original.stateDir, warn: ignoreWarnings })

    assert.equal(JSON.stringify(result), JSON.stringify(['r1', 'r2', 'en vivo']))
    assert.deepEqual(
      backend.requests.map((request) => request.prompt),
      ['cola'],
    )
  })

  test('replays the first 3 of 5 agents from the cache and runs the other 2 live', async () => {
    const body = "const out = []\nfor (const n of [1, 2, 3, 4, 5]) out.push(await agent('paso ' + n))\nreturn out"
    const original = await killedAt(body, (request) => `antes ${request.prompt}`, 'paso 4')
    const backend = new FakeBackend((request) => `después ${request.prompt}`)

    const { runId, result } = await resumeRun(original.runId, {
      backend,
      stateDir: original.stateDir,
      warn: ignoreWarnings,
    })

    assert.equal(runId, original.runId)
    assert.equal(
      JSON.stringify(result),
      JSON.stringify(['antes paso 1', 'antes paso 2', 'antes paso 3', 'después paso 4', 'después paso 5']),
    )
    assert.deepEqual(
      backend.requests.map((request) => request.prompt),
      ['paso 4', 'paso 5'],
    )
  })

  test('appends to the same run directory and journals which calls came from the cache', async () => {
    const body = "const out = []\nfor (const n of [1, 2, 3]) out.push(await agent('paso ' + n))\nreturn out"
    const original = await killedAt(body, () => 'ok', 'paso 3')

    await resumeRun(original.runId, {
      backend: new FakeBackend(() => 'ok'),
      stateDir: original.stateDir,
      warn: ignoreWarnings,
    })

    assert.deepEqual(readdirSync(join(original.stateDir, 'runs')), [original.runId])
    const events = journalOf(original.stateDir, original.runId)
    assert.deepEqual(
      events.map((event) => event.seq),
      events.map((_, index) => index + 1),
    )
    const resumed = afterResume(original.stateDir, original.runId).filter((event) => event.type === 'agent-end')
    assert.deepEqual(
      resumed.map((event) => [event.output, event.cached ?? false]),
      [
        ['ok', true],
        ['ok', true],
        ['ok', false],
      ],
    )
    const agentIds = events.filter((event) => event.type === 'agent-start').map((event) => event.agentId)
    assert.equal(new Set(agentIds).size, agentIds.length)
    const metadata = JSON.parse(readFileSync(join(original.stateDir, 'runs', original.runId, 'run.json'), 'utf8'))
    assert.equal(metadata.status, 'completed')
  })

  test('keeps the budget the run started with', async () => {
    const stateDir = makeTempDir()
    const { runId } = await executeRun(parseWorkflow(`${META}return budget.total`, '/repo/wf.mjs'), {
      backend: new FakeBackend(() => 'ok'),
      cwd: makeTempDir(),
      stateDir,
      budget: 20000,
    })

    const { result } = await resumeRun(runId, { backend: new FakeBackend(() => 'ok'), stateDir, warn: ignoreWarnings })

    assert.equal(result, 20000)
  })

  test('a fully cached resume leaves budget.spent() at 0', async () => {
    const stateDir = makeTempDir()
    const script = parseWorkflow(
      `${META}await parallel([() => agent('a'), () => agent('b')])\nreturn budget.spent()`,
      '/repo/wf.mjs',
    )
    const original = await executeRun(script, {
      backend: new FakeBackend(() => 'ok', { outputTokens: () => 7 }),
      cwd: makeTempDir(),
      stateDir,
      budget: 1000,
    })
    const backend = new FakeBackend(() => 'ok', { outputTokens: () => 7 })

    const { result } = await resumeRun(original.runId, { backend, stateDir, warn: ignoreWarnings })

    assert.equal(original.result, 14)
    assert.equal(result, 0)
    assert.equal(backend.requests.length, 0)
  })

  test('serves cached calls without spending or checking the budget', async () => {
    const stateDir = makeTempDir()
    const { runId } = await executeRun(parseWorkflow(`${META}return agent('cacheado')`, '/repo/wf.mjs'), {
      backend: new FakeBackend(() => 'previo'),
      cwd: makeTempDir(),
      stateDir,
      budget: 5,
    })
    const backend = new FakeBackend(() => 'vivo', { outputTokens: () => 10 })

    const { result } = await resumeRun(runId, {
      backend,
      stateDir,
      scriptPath: writeScript(
        "await agent('vivo')\nconst spent = budget.spent()\nreturn [await agent('cacheado'), spent, budget.spent()]",
      ),
      warn: ignoreWarnings,
    })

    assert.equal(JSON.stringify(result), JSON.stringify(['previo', 10, 10]))
  })

  test('drops a truncated last journal line before appending', async () => {
    const original = await killedAt("await agent('uno')\nreturn agent('dos')", () => 'ok', 'dos')
    appendFileSync(join(original.stateDir, 'runs', original.runId, 'journal.jsonl'), '{"seq":99,"ty')

    await resumeRun(original.runId, {
      backend: new FakeBackend(() => 'ok'),
      stateDir: original.stateDir,
      warn: ignoreWarnings,
    })

    const events = journalOf(original.stateDir, original.runId)
    assert.equal(events.at(-1)?.type, 'run-end')
    assert.deepEqual(
      events.map((event) => event.seq),
      events.map((_, index) => index + 1),
    )
  })
})

describe('perigeo resume --foreground', () => {
  const script = (value: string) => `${META}await agent('x')\nreturn '${value}'\n`

  const runInRepo = () => {
    const repo = makeTempDir()
    git(repo, 'init', '-q')
    writeFileSync(join(repo, 'wf.mjs'), script('v1'))
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'init')
    const stateDir = makeTempDir()
    const claude = fakeClaude({ PERIGEO_HOME: stateDir })
    const perigeo = (...args: string[]) =>
      spawnSync(process.execPath, [MAIN, ...args], { cwd: repo, env: withoutGit(claude.env), encoding: 'utf8' })
    const run = perigeo('run', './wf.mjs', '--foreground')
    assert.equal(run.status, 0, run.stderr)
    const [runId] = readdirSync(join(stateDir, 'runs'))
    return { repo, runId, perigeo, claude }
  }

  test('uses the frozen script.mjs even if the repo file changed', () => {
    const { repo, runId, perigeo } = runInRepo()
    writeFileSync(join(repo, 'wf.mjs'), script('v2'))

    const resumed = perigeo('resume', runId, '--foreground')

    assert.equal(resumed.status, 0, resumed.stderr)
    assert.equal(resumed.stderr, '')
    assert.equal(resumed.stdout, 'v1\n')
  })

  test('--script uses the edited file and reuses the unchanged calls', () => {
    const { repo, runId, perigeo, claude } = runInRepo()
    writeFileSync(join(repo, 'wf-editado.mjs'), script('editado'))

    const resumed = perigeo('resume', runId, '--foreground', '--script', './wf-editado.mjs')

    assert.equal(resumed.status, 0, resumed.stderr)
    assert.equal(resumed.stdout, 'editado\n')
    assert.equal(claude.calls().length, 1)
  })

  test('warns with both SHAs when the repo HEAD moved and carries on', () => {
    const { repo, runId, perigeo } = runInRepo()
    const before = git(repo, 'rev-parse', 'HEAD').trim()
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'otro')
    const after = git(repo, 'rev-parse', 'HEAD').trim()

    const resumed = perigeo('resume', runId, '--foreground')

    assert.equal(resumed.status, 0, resumed.stderr)
    assert.match(resumed.stderr, new RegExp(`warning: .*${before}.*${after}`))
    assert.equal(resumed.stdout, 'v1\n')
  })
})

describe('perigeo resume', () => {
  const killChildOf = (t: TestContext, stateDir: string, runId: string) =>
    t.after(() => {
      const { pid } = JSON.parse(readFileSync(join(stateDir, 'runs', runId, 'run.json'), 'utf8'))
      if (pid !== process.pid && pidAlive(pid)) process.kill(pid)
    })

  const crashedOnSecondAgent = () => {
    const repo = makeTempDir()
    writeFileSync(join(repo, 'wf.mjs'), `${META}await agent('uno')\nreturn agent('dos')\n`)
    const bin = makeTempDir()
    const marker = join(bin, 'first-call-done')
    writeFileSync(
      join(bin, 'claude'),
      `#!/bin/sh\nif [ -e '${marker}' ]; then kill -9 $PPID; exit 1; fi\ntouch '${marker}'\nexec '${FAKE_CLAUDE}' "$@"\n`,
    )
    chmodSync(join(bin, 'claude'), 0o755)
    const stateDir = makeTempDir()
    const claude = fakeClaude({ PERIGEO_HOME: stateDir })
    const env = withoutGit(claude.env)
    const crashed = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground'], {
      cwd: repo,
      env: { ...env, PATH: `${bin}${delimiter}${env.PATH}` },
      encoding: 'utf8',
    })
    assert.equal(crashed.signal, 'SIGKILL')
    const [runId] = readdirSync(join(stateDir, 'runs'))
    return { repo, stateDir, runId, env, claude }
  }

  test('detaches, prints the runId and follows the run to completed, serving the earlier agents from the cache', (t) => {
    const crashed = crashedOnSecondAgent()
    killChildOf(t, crashed.stateDir, crashed.runId)

    const resumed = spawnSync(process.execPath, [MAIN, 'resume', crashed.runId], {
      cwd: crashed.repo,
      env: crashed.env,
      encoding: 'utf8',
    })

    assert.equal(resumed.status, 0, resumed.stderr)
    const lines = resumed.stdout.trimEnd().split('\n')
    assert.equal(lines[0], crashed.runId)
    assert.equal(lines.at(-1), 'run-end completed  pong')
    const ends = afterResume(crashed.stateDir, crashed.runId).filter((event) => event.type === 'agent-end')
    assert.deepEqual(
      ends.map((event) => [event.output, event.cached ?? false]),
      [
        ['pong', true],
        ['pong', false],
      ],
    )
    assert.equal(crashed.claude.calls().length, 2)
  })

  test('warns in the terminal when the repo HEAD moved before detaching', (t) => {
    const repo = makeTempDir()
    git(repo, 'init', '-q')
    writeFileSync(join(repo, 'wf.mjs'), `${META}return 'v1'\n`)
    git(repo, 'add', '.')
    git(repo, 'commit', '-q', '-m', 'init')
    const stateDir = makeTempDir()
    const env = withoutGit(fakeClaude({ PERIGEO_HOME: stateDir }).env)
    const perigeo = (...args: string[]) =>
      spawnSync(process.execPath, [MAIN, ...args], { cwd: repo, env, encoding: 'utf8' })
    assert.equal(perigeo('run', './wf.mjs', '--foreground').status, 0)
    const [runId] = readdirSync(join(stateDir, 'runs'))
    killChildOf(t, stateDir, runId)
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'otro')

    const resumed = perigeo('resume', runId)

    assert.equal(resumed.status, 0, resumed.stderr)
    assert.match(resumed.stderr, /warning: repo HEAD changed/)
    assert.equal(resumed.stdout.trimEnd().split('\n').at(-1), 'run-end completed  v1')
  })
})
