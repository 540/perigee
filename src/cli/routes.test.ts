import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { readJournal } from '../journal/run-directory.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { CODEX_USAGE, codexTurn, FAKE_CODEX, fakeCodex } from '../testing/fake-codex.ts'
import { deadPid, MAIN, prepareRun } from '../testing/prepared-runs.ts'
import { watchRun } from './watch.ts'

const META = "export const meta = { name: 'implement', description: 'workflow de prueba' }\n"
const BODY = "return [await agent('hola'), await agent('revisa', { label: 'review:security', model: 'haiku' })]"
const TO_CODEX = { implement: [{ match: { label: 'review:*' }, backend: 'codex-cli', model: 'gpt-6.1-sol' }] }

const writeRoutes = (path: string, sections: unknown) => {
  mkdirSync(join(path, '..'), { recursive: true })
  writeFileSync(path, typeof sections === 'string' ? sections : JSON.stringify(sections))
  return path
}

const setup = () => {
  const home = makeTempDir()
  const repo = makeTempDir()
  writeFileSync(join(home, 'config.json'), JSON.stringify({ backends: { 'codex-cli': { binary: FAKE_CODEX } } }))
  writeFileSync(join(repo, 'wf.mjs'), META + BODY)
  return { home, repo, repoRoutes: join(repo, '.perigeo', 'routes.json'), homeRoutes: join(home, 'routes.json') }
}

const perigeo = (home: string, args: string[], cwd: string) => {
  const claude = fakeClaude()
  const codex = fakeCodex([codexTurn('thread_1', 'revisado', CODEX_USAGE)])
  const child = spawnSync(process.execPath, [MAIN, ...args, '--foreground'], {
    cwd,
    env: {
      ...claude.env,
      FAKE_CODEX_TURNS: codex.env.FAKE_CODEX_TURNS,
      FAKE_CODEX_RECORD: codex.env.FAKE_CODEX_RECORD,
      PERIGEO_HOME: home,
    },
    encoding: 'utf8',
  })
  const runs = join(home, 'runs')
  const runDir = () => join(runs, readdirSync(runs)[0])
  return {
    ...child,
    created: () => existsSync(runs),
    runId: () => readdirSync(runs)[0],
    claudePrompts: () => (existsSync(claude.env.FAKE_CLAUDE_RECORD) ? claude.calls().map((call) => call.stdin) : []),
    codexModels: () =>
      existsSync(codex.env.FAKE_CODEX_RECORD)
        ? codex.calls().map((call) => call.argv[call.argv.indexOf('-m') + 1])
        : [],
    routesPath: () => JSON.parse(readFileSync(join(runDir(), 'run.json'), 'utf8')).effectiveConfig.routes,
    events: () => readJournal(join(runDir(), 'journal.jsonl')),
  }
}

const run = (home: string, repo: string, flags: string[] = []) => perigeo(home, ['run', './wf.mjs', ...flags], repo)

describe('routes file through the CLI', () => {
  test('with no routes file every agent runs on the default backend and the effective config records no routes', () => {
    const { home, repo } = setup()

    const child = run(home, repo)

    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.stderr, '')
    assert.deepEqual(child.claudePrompts(), ['hola', 'revisa'])
    assert.deepEqual(child.codexModels(), [])
    assert.equal(child.routesPath(), null)
  })

  test('the routes file of the repository routes the matched agent and its path is in the effective config', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, TO_CODEX)

    const child = run(home, repo)

    assert.equal(child.status, 0, child.stderr)
    assert.deepEqual(child.claudePrompts(), ['hola'])
    assert.deepEqual(child.codexModels(), ['gpt-6.1-sol'])
    assert.equal(child.routesPath(), repoRoutes)
  })

  test('the routes file of the home applies when the repository has none', () => {
    const { home, repo, homeRoutes } = setup()
    writeRoutes(homeRoutes, TO_CODEX)

    const child = run(home, repo)

    assert.deepEqual(child.codexModels(), ['gpt-6.1-sol'])
    assert.equal(child.routesPath(), homeRoutes)
  })

  test('the --routes file wins over the file of the repository', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, TO_CODEX)
    const flag = writeRoutes(join(repo, 'mine.json'), { '*': [{ match: { model: 'haiku' }, model: 'opus' }] })

    const child = run(home, repo, ['--routes', 'mine.json'])

    assert.equal(child.status, 0, child.stderr)
    assert.deepEqual(child.codexModels(), [])
    assert.deepEqual(child.claudePrompts(), ['hola', 'revisa'])
    assert.equal(child.routesPath(), flag)
  })

  test('a --routes flag that names a missing file stops the run before any agent', () => {
    const { home, repo } = setup()

    const child = run(home, repo, ['--routes', 'missing.json'])

    assert.equal(child.status, 1)
    assert.match(child.stderr, /routes file not found: .*missing\.json/)
    assert.equal(child.created(), false)
  })

  test('an invalid routes file stops the run before any agent and names the file and the path of the fault', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, { implement: [{ match: {}, backend: 'gemini-cli' }] })

    const child = run(home, repo)

    assert.equal(child.status, 1)
    assert.equal(
      child.stderr,
      `perigeo: Error: invalid routes ${repoRoutes}: /implement/0/backend must be one of claude-cli, codex-cli, opencode-cli, antigravity-cli\nperigeo: failure: invalid-config\n`,
    )
    assert.equal(child.created(), false)
  })

  test('resume resolves the routes file again from the repository of the run and re-runs a changed route', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, TO_CODEX)
    const first = run(home, repo)
    assert.deepEqual(first.codexModels(), ['gpt-6.1-sol'])
    const elsewhere = makeTempDir()

    const same = perigeo(home, ['resume', first.runId()], elsewhere)
    assert.equal(same.status, 0, same.stderr)
    assert.deepEqual([same.claudePrompts(), same.codexModels()], [[], []])
    assert.equal(same.routesPath(), repoRoutes)

    rmSync(repoRoutes)
    const changed = perigeo(home, ['resume', first.runId()], elsewhere)
    assert.equal(changed.status, 0, changed.stderr)
    assert.deepEqual(changed.claudePrompts(), ['revisa'])
    assert.equal(changed.routesPath(), null)
  })

  test('resume validates the routes file before any agent', () => {
    const { home, repo, repoRoutes } = setup()
    const first = run(home, repo)
    writeRoutes(repoRoutes, '{')

    const resumed = perigeo(home, ['resume', first.runId()], repo)

    assert.equal(resumed.status, 1)
    assert.match(resumed.stderr, new RegExp(`invalid routes ${repoRoutes}: `))
    assert.deepEqual(resumed.claudePrompts(), [])
  })

  test('a detached run gets the --routes file resolved from the cwd of the command', async () => {
    const { home, repo } = setup()
    writeRoutes(join(repo, 'mine.json'), { '*': [{ match: {}, model: 'opus' }] })
    const claude = fakeClaude({ PERIGEO_HOME: home })

    const child = spawn(process.execPath, [MAIN, 'run', './wf.mjs', '--routes', 'mine.json'], {
      cwd: repo,
      env: claude.env,
    })
    const code = await new Promise((resolve) => child.on('close', resolve))

    assert.equal(code, 0)
    assert.deepEqual(
      claude.calls().map((call) => call.argv[call.argv.indexOf('--model') + 1]),
      ['opus', 'opus'],
    )
  })
})

describe('report of the unmatched rules', () => {
  test('watch prints each rule that matched no agent before run-end', () => {
    const stateDir = makeTempDir()
    prepareRun(stateDir, {
      runId: 'wf-1',
      pid: deadPid(),
      events: [
        { type: 'run-start', runId: 'wf-1' },
        { type: 'unmatched-route', section: 'implement', index: 1, match: { label: 'review:security' } },
        { type: 'run-end', status: 'completed', result: 'ok' },
      ],
    })

    const child = spawnSync(process.execPath, [MAIN, 'watch', 'wf-1'], {
      env: { ...process.env, PERIGEO_HOME: stateDir },
      encoding: 'utf8',
    })

    assert.equal(
      child.stdout,
      'run-start wf-1\nunmatched-route implement[1] {"label":"review:security"}\nrun-end completed  ok\n',
    )
  })

  test('the tree view of watch shows each rule that matched no agent', async () => {
    const runDir = prepareRun(makeTempDir(), {
      runId: 'wf-1',
      pid: deadPid(),
      events: [
        { type: 'run-start', runId: 'wf-1' },
        { type: 'unmatched-route', section: '*', index: 0, match: { model: 'haiku' } },
        { type: 'run-end', status: 'completed', result: 'ok' },
      ],
    })
    const writes: string[] = []

    await watchRun(runDir, { tty: true, write: (text) => writes.push(text) })

    assert.deepEqual(writes, ['wf-1  completed\nunmatched route *[0] {"model":"haiku"}\nrun completed  ok\n'])
  })

  test('a run reports the rules of * and of its workflow that matched no agent', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, {
      '*': [{ match: { model: 'opus' }, backend: 'codex-cli' }],
      implement: [...TO_CODEX.implement, { match: { phase: 'Review' }, model: 'opus' }],
      review: [{ match: { label: 'nunca' }, model: 'opus' }],
    })

    const child = run(home, repo)

    assert.deepEqual(
      child
        .events()
        .filter((event) => event.type === 'unmatched-route')
        .map(({ section, index }) => `${section}[${index}]`),
      ['*[0]', 'implement[1]'],
    )
    assert.equal(
      child.stderr,
      'perigeo: warning: route *[0] {"model":"opus"} matched no agent\nperigeo: warning: route implement[1] {"phase":"Review"} matched no agent\n',
    )
    assert.equal(child.stdout, '["pong","revisado"]\n')
  })

  test('a resume counts a cached agent as a match of its rule', () => {
    const { home, repo, repoRoutes } = setup()
    writeRoutes(repoRoutes, TO_CODEX)
    const first = run(home, repo)

    const resumed = perigeo(home, ['resume', first.runId()], repo)

    assert.equal(resumed.status, 0, resumed.stderr)
    assert.deepEqual(resumed.codexModels(), [])
    assert.equal(resumed.stderr, '')
    assert.deepEqual(
      resumed.events().filter((event) => event.type === 'unmatched-route'),
      [],
    )
  })
})
