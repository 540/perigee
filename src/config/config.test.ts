import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readJournal } from '../journal/run-directory.ts'
import { FAKE_AGY, fakeAgy, recordedTurn } from '../testing/fake-agy.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { FAKE_OPENCODE, fakeOpencode, opencodeTurn } from '../testing/fake-opencode.ts'
import { MAIN } from '../testing/prepared-runs.ts'
import { agentTimeout, backendConcurrency, configErrors, permissionMode } from './__cases__/config.cases.ts'

const META = "export const meta = { name: 'wf', description: 'workflow de prueba' }\n"
const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fake-claude/claude', import.meta.url))
const FORBIDDEN = ['Workflow', 'ScheduleWakeup', 'CronCreate', 'CronDelete', 'RemoteTrigger']
const CODEX_DEFAULTS = {
  binary: 'codex',
  concurrency: 6,
  sandbox: 'workspace-write',
  formatTimeoutSeconds: 300,
  language: null,
  model: null,
}
const OPENCODE_DEFAULTS = {
  binary: 'opencode',
  concurrency: 6,
  autoApprove: false,
  variants: { low: 'low', medium: 'medium', high: 'high', xhigh: 'high', max: 'high' },
  language: null,
  model: null,
}
const ANTIGRAVITY_DEFAULTS = {
  binary: 'agy',
  concurrency: 6,
  mode: 'accept-edits',
  skipPermissions: false,
  language: null,
  model: null,
}
const TWO_AGENTS = "return await parallel([() => agent('uno'), () => agent('dos')])"

type Perigee = {
  config?: string
  flags?: string[]
  body?: string
  env?: Record<string, string>
  home?: string
  command?: string[]
}

const perigee = ({
  config,
  flags = [],
  body = "return await agent('hola')",
  env = {},
  home = makeTempDir(),
  command,
}: Perigee) => {
  if (config !== undefined) writeFileSync(join(home, 'config.json'), config)
  const cwd = makeTempDir()
  writeFileSync(join(cwd, 'wf.mjs'), META + body)
  const fake = fakeClaude(env)
  const child = spawnSync(process.execPath, [MAIN, ...(command ?? ['run', './wf.mjs']), '--foreground', ...flags], {
    cwd,
    env: { ...fake.env, PERIGEE_HOME: home },
    encoding: 'utf8',
  })
  const runs = join(home, 'runs')
  const runDir = () => join(runs, readdirSync(runs)[0])
  return {
    ...child,
    home,
    runId: () => readdirSync(runs)[0],
    created: () => existsSync(runs),
    launched: () => existsSync(fake.env.FAKE_CLAUDE_RECORD),
    calls: fake.calls,
    effective: () => JSON.parse(readFileSync(join(runDir(), 'run.json'), 'utf8')).effectiveConfig,
    agentEnds: () => readJournal(join(runDir(), 'journal.jsonl')).filter((event) => event.type === 'agent-end'),
  }
}

const claudeConfig = (settings: Record<string, unknown>) => JSON.stringify({ backends: { 'claude-cli': settings } })

const optional = (key: string, value: unknown) => (value === null ? {} : { [key]: value })

const flagIf = (flag: string, value: unknown) => (value === null ? [] : [flag, String(value)])

const argAfter = (argv: string[], flag: string) => argv[argv.indexOf(flag) + 1]

describe('configuration', () => {
  for (const c of backendConcurrency.cases) {
    test(`${c.id}: claude -p concurrency ${c.fileValue} in the file and ${c.flagValue} by flag is ${c.effective}`, () => {
      const child = perigee({
        config: claudeConfig(optional('concurrency', c.fileValue)),
        flags: flagIf('--concurrency', c.flagValue),
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().backends['claude-cli'].concurrency, c.effective)
    })
  }

  for (const c of agentTimeout.cases) {
    test(`${c.id}: agent timeout ${c.fileValue} in the file and ${c.flagValue} by flag is ${c.effective} minutes`, () => {
      const child = perigee({
        config: JSON.stringify(optional('agentTimeoutMinutes', c.fileValue)),
        flags: flagIf('--agent-timeout', c.flagValue),
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().agentTimeoutMinutes, c.effective)
    })
  }

  for (const c of permissionMode.cases) {
    test(`${c.id}: permission mode ${c.fileValue} in the file with skip flag ${c.skipPermissionsFlag} is ${c.effective}`, () => {
      const child = perigee({
        config: claudeConfig(optional('permissionMode', c.fileValue)),
        flags: c.skipPermissionsFlag ? ['--dangerously-skip-permissions'] : [],
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().backends['claude-cli'].permissionMode, c.effective)
      assert.equal(argAfter(child.calls()[0].argv, '--permission-mode'), c.effective)
    })
  }

  test('the --permission-mode flag overrides the permission mode of the file', () => {
    const child = perigee({ config: claudeConfig({ permissionMode: 'plan' }), flags: ['--permission-mode', 'auto'] })

    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.effective().backends['claude-cli'].permissionMode, 'auto')
    assert.equal(argAfter(child.calls()[0].argv, '--permission-mode'), 'auto')
  })

  test('the skip flag wins over the --permission-mode flag', () => {
    const child = perigee({ flags: ['--permission-mode', 'auto', '--dangerously-skip-permissions'] })

    assert.equal(child.status, 0, child.stderr)
    assert.equal(argAfter(child.calls()[0].argv, '--permission-mode'), 'bypassPermissions')
  })

  test('rejects an unknown --permission-mode before launching any agent', () => {
    const child = perigee({ flags: ['--permission-mode', 'bypassPermissions'] })

    assert.match(
      child.stderr,
      /--permission-mode expects one of acceptEdits, auto, manual, dontAsk, plan: bypassPermissions/,
    )
    assert.equal(child.status, 1)
    assert.equal(child.launched(), false)
    assert.equal(child.created(), false)
  })

  test('each --disallowed-tools flag adds a rule to the forbidden tools and to those of the file', () => {
    const child = perigee({
      config: claudeConfig({ disallowedTools: ['Bash(gh pr merge*)'] }),
      flags: ['--disallowed-tools', 'Bash(git push* -f*)', '--disallowed-tools', 'Workflow', '--model', 'haiku'],
    })

    const rules = [...FORBIDDEN, 'Bash(gh pr merge*)', 'Bash(git push* -f*)']
    assert.equal(child.status, 0, child.stderr)
    assert.deepEqual(child.effective().backends['claude-cli'].disallowedTools, rules)
    const { argv } = child.calls()[0]
    assert.deepEqual(argv.slice(argv.indexOf('--disallowedTools') + 1, argv.indexOf('--model')), rules)
  })

  test('--setting-sources reaches claude and wins over the file', () => {
    const child = perigee({
      config: claudeConfig({ settingSources: ['user', 'project'] }),
      flags: ['--setting-sources', 'project,local'],
    })

    assert.equal(child.status, 0, child.stderr)
    const claude = child.effective().backends['claude-cli']
    assert.deepEqual(claude.settingSources, ['project', 'local'])
    const { argv } = child.calls()[0]
    assert.equal(argv[argv.indexOf('--setting-sources') + 1], 'project,local')
  })

  test('without settingSources claude reads every source of settings', () => {
    const child = perigee({})

    const { argv } = child.calls()[0]
    assert.ok(!argv.includes('--setting-sources'))
  })

  test('--language reaches every backend, claude beside the output style, and wins over the file', () => {
    const child = perigee({ config: claudeConfig({ language: 'Deutsch' }), flags: ['--language', 'English'] })

    assert.equal(child.status, 0, child.stderr)
    const { backends } = child.effective()
    for (const name of ['claude-cli', 'codex-cli', 'opencode-cli', 'antigravity-cli'])
      assert.equal(backends[name].language, 'English', name)
    assert.deepEqual(JSON.parse(argAfter(child.calls()[0].argv, '--settings')), {
      outputStyle: 'default',
      language: 'English',
    })
  })

  test('an empty language in the file exits 1 before launching any agent', () => {
    const child = perigee({ config: claudeConfig({ language: '' }) })

    assert.equal(child.status, 1)
    assert.match(child.stderr, /invalid config .*\/backends\/claude-cli\/language/)
    assert.equal(child.launched(), false)
  })

  test('--setting-sources with an unknown source exits 1 before launching any agent', () => {
    const child = perigee({ flags: ['--setting-sources', 'project,global'] })

    assert.equal(child.status, 1)
    assert.match(child.stderr, /--setting-sources expects/)
    assert.equal(child.launched(), false)
  })

  for (const settingSources of [['global'], [], ['project', 'project']]) {
    test(`config file settingSources ${JSON.stringify(settingSources)} exits 1 before launching any agent`, () => {
      const child = perigee({ config: claudeConfig({ settingSources }) })

      assert.equal(child.status, 1)
      assert.match(child.stderr, /invalid config .*\/backends\/claude-cli\/settingSources/)
      assert.equal(child.launched(), false)
    })
  }

  for (const c of configErrors.cases) {
    test(`${c.id}: config file ${c.fileContent} exits ${c.exitCode} before launching any agent`, () => {
      const child = perigee({ config: c.fileContent === 'missing-file' ? undefined : c.fileContent })

      assert.equal(child.status, c.exitCode)
      if (c.errorContains === null) assert.equal(child.stderr, '')
      else assert.match(child.stderr, new RegExp(`invalid config .*${c.errorContains}`))
      assert.equal(child.launched(), c.exitCode === 0)
      assert.equal(child.created(), c.exitCode === 0)
    })
  }

  test('records the defaults as the effective config when there is no file', () => {
    const child = perigee({})

    assert.deepEqual(child.effective(), {
      backends: {
        'claude-cli': {
          binary: 'claude',
          auth: 'subscription',
          concurrency: 6,
          permissionMode: 'acceptEdits',
          disallowedTools: FORBIDDEN,
          settingSources: null,
          language: null,
          model: null,
        },
        'codex-cli': CODEX_DEFAULTS,
        'opencode-cli': OPENCODE_DEFAULTS,
        'antigravity-cli': ANTIGRAVITY_DEFAULTS,
      },
      maxConcurrency: 16,
      maxAgents: 1000,
      agentTimeoutMinutes: 60,
      routes: null,
    })
  })

  test('records and applies every key of the file', () => {
    const child = perigee({
      config: JSON.stringify({
        backends: {
          'claude-cli': {
            binary: FAKE_CLAUDE,
            auth: 'api-key',
            concurrency: 2,
            permissionMode: 'plan',
            disallowedTools: ['Bash', 'Workflow'],
            settingSources: ['project'],
            language: 'Deutsch',
            model: 'sonnet',
          },
        },
        maxConcurrency: 3,
        maxAgents: 5,
        agentTimeoutMinutes: 10,
      }),
      env: { PATH: String(process.env.PATH), ANTHROPIC_API_KEY: 'sk-equipo' },
    })

    assert.equal(child.status, 0, child.stderr)
    assert.deepEqual(child.effective(), {
      backends: {
        'claude-cli': {
          binary: FAKE_CLAUDE,
          auth: 'api-key',
          concurrency: 2,
          permissionMode: 'plan',
          disallowedTools: [...FORBIDDEN, 'Bash'],
          settingSources: ['project'],
          language: 'Deutsch',
          model: 'sonnet',
        },
        'codex-cli': CODEX_DEFAULTS,
        'opencode-cli': OPENCODE_DEFAULTS,
        'antigravity-cli': ANTIGRAVITY_DEFAULTS,
      },
      maxConcurrency: 3,
      maxAgents: 5,
      agentTimeoutMinutes: 10,
      routes: null,
    })
    const { argv } = child.calls()[0]
    assert.deepEqual(argv.slice(argv.indexOf('--disallowedTools') + 1, argv.indexOf('--model')), [...FORBIDDEN, 'Bash'])
    assert.equal(argAfter(argv, '--model'), 'sonnet')
  })

  test('with subscription auth claude -p receives neither ANTHROPIC_API_KEY nor ANTHROPIC_AUTH_TOKEN', () => {
    const child = perigee({
      config: claudeConfig({ auth: 'subscription' }),
      env: { ANTHROPIC_API_KEY: 'sk-equipo', ANTHROPIC_AUTH_TOKEN: 'token-equipo' },
    })

    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.calls()[0].apiKey, null)
    assert.equal(child.calls()[0].authToken, null)
  })

  test('the default auth is subscription and drops ANTHROPIC_API_KEY from claude -p', () => {
    const child = perigee({ env: { ANTHROPIC_API_KEY: 'sk-equipo' } })

    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.calls()[0].apiKey, null)
  })

  test('with api-key auth claude -p receives ANTHROPIC_API_KEY', () => {
    const child = perigee({ config: claudeConfig({ auth: 'api-key' }), env: { ANTHROPIC_API_KEY: 'sk-equipo' } })

    assert.equal(child.status, 0, child.stderr)
    assert.equal(child.calls()[0].apiKey, 'sk-equipo')
  })

  for (const [name, env] of [
    ['undefined', {}],
    ['empty', { ANTHROPIC_API_KEY: '' }],
  ] as const) {
    test(`api-key auth with ANTHROPIC_API_KEY ${name} exits 1 before launching any agent`, () => {
      const child = perigee({ config: claudeConfig({ auth: 'api-key' }), env })

      assert.equal(child.status, 1)
      assert.match(child.stderr, /invalid config .*auth api-key requires ANTHROPIC_API_KEY in the environment/)
      assert.equal(child.launched(), false)
      assert.equal(child.created(), false)
    })
  }

  test('resume with api-key auth and no ANTHROPIC_API_KEY fails before launching any agent', () => {
    const first = perigee({ body: "return await agent('hola')" })
    const resumed = perigee({
      home: first.home,
      config: claudeConfig({ auth: 'api-key' }),
      command: ['resume', first.runId()],
    })

    assert.equal(resumed.status, 1)
    assert.match(resumed.stderr, /auth api-key requires ANTHROPIC_API_KEY/)
    assert.equal(resumed.launched(), false)
  })

  test('the --model flag overrides the default model of the file but not the model of the call', () => {
    const child = perigee({
      config: claudeConfig({ model: 'sonnet' }),
      flags: ['--model', 'haiku'],
      body: "return [await agent('no model'), await agent('with model', { model: 'opus' })]",
    })

    assert.deepEqual(
      child.calls().map((call) => argAfter(call.argv, '--model')),
      ['haiku', 'opus'],
    )
  })

  test('the claude -p concurrency limits the agents running at once', () => {
    const child = perigee({ body: TWO_AGENTS, flags: ['--concurrency', '1'], env: { FAKE_CLAUDE_DELAY_MS: '300' } })

    assert.ok(Math.max(...child.agentEnds().map((event) => Number(event.durationMs))) >= 600)
  })

  test('the global concurrency limits the agents running at once', () => {
    const child = perigee({
      body: TWO_AGENTS,
      config: JSON.stringify({ maxConcurrency: 1 }),
      env: { FAKE_CLAUDE_DELAY_MS: '300' },
    })

    assert.ok(Math.max(...child.agentEnds().map((event) => Number(event.durationMs))) >= 600)
  })

  test('the agent timeout ends the agent with null and reason timeout', () => {
    const child = perigee({ flags: ['--agent-timeout', '0.001'], env: { FAKE_CLAUDE_DELAY_MS: '2000' } })

    assert.equal(child.stdout, 'null\n')
    assert.equal(child.agentEnds()[0].reason, 'timeout')
  })

  test('the agent limit of the file fails the run past it', () => {
    const child = perigee({
      body: "await agent('uno')\nreturn await agent('dos')",
      config: JSON.stringify({ maxAgents: 1 }),
    })

    assert.match(child.stderr, /at most 1 agents/)
    assert.equal(child.status, 1)
  })

  test('rejects a non positive --concurrency before launching any agent', () => {
    const child = perigee({ flags: ['--concurrency', '0'] })

    assert.match(child.stderr, /--concurrency expects a positive number: 0/)
    assert.equal(child.launched(), false)
  })

  test('resume reads the config again and re-runs the agents whose default model changed', () => {
    const first = perigee({ config: claudeConfig({ model: 'sonnet' }), body: "return await agent('hola')" })
    const resumeWith = (model: string) =>
      perigee({ home: first.home, config: claudeConfig({ model }), command: ['resume', first.runId()] })

    const same = resumeWith('sonnet')
    assert.equal(same.launched(), false)
    assert.equal(same.agentEnds().at(-1)?.cached, true)

    const changed = resumeWith('opus')
    assert.equal(argAfter(changed.calls()[0].argv, '--model'), 'opus')
    assert.equal(changed.agentEnds().at(-1)?.cached, undefined)
    assert.equal(changed.effective().backends['claude-cli'].model, 'opus')
  })

  test('resume validates the config before launching any agent', () => {
    const first = perigee({})
    const resumed = perigee({ home: first.home, config: '{"foo":1}', command: ['resume', first.runId()] })

    assert.match(resumed.stderr, /invalid config .*foo/)
    assert.equal(resumed.launched(), false)
  })

  for (const [key, config] of [
    ['/defaultBackend', { defaultBackend: 'codex-cli' }],
    ['/backends/codex-cli/models', { backends: { 'codex-cli': { models: { haiku: 'gpt-6-luna' } } } }],
    ['/backends/opencode-cli/models', { backends: { 'opencode-cli': { models: { haiku: 'helmcode/qwen3.6' } } } }],
    ['/backends/antigravity-cli/sandbox', { backends: { 'antigravity-cli': { sandbox: true } } }],
  ] as const) {
    test(`rejects ${key} as an unknown key before launching any agent`, () => {
      const child = perigee({ config: JSON.stringify(config) })

      assert.equal(child.status, 1)
      assert.match(child.stderr, new RegExp(`invalid config .*unknown key ${key}`))
      assert.equal(child.launched(), false)
      assert.equal(child.created(), false)
    })
  }

  test('a match-all rule of the routes file runs every agent through opencode run', () => {
    const home = makeTempDir()
    writeFileSync(
      join(home, 'config.json'),
      JSON.stringify({ backends: { 'opencode-cli': { binary: FAKE_OPENCODE } } }),
    )
    writeFileSync(
      join(home, 'routes.json'),
      JSON.stringify({ '*': [{ match: {}, backend: 'opencode-cli', model: 'helmcode/deepseek-v4-flash' }] }),
    )
    const cwd = makeTempDir()
    writeFileSync(join(cwd, 'wf.mjs'), `${META}return await agent('hola', { model: 'haiku' })`)
    const fake = fakeOpencode([opencodeTurn('ses_1', 'bye')])

    const child = spawnSync(
      process.execPath,
      [MAIN, 'run', './wf.mjs', '--foreground', '--dangerously-skip-permissions'],
      {
        cwd,
        env: { ...fake.env, PERIGEE_HOME: home },
        encoding: 'utf8',
      },
    )

    assert.equal(child.status, 0, child.stderr)
    const { argv } = fake.calls()[0]
    assert.equal(argAfter(argv, '--model'), 'helmcode/deepseek-v4-flash')
    assert.ok(argv.includes('--auto'))
  })

  test('rejects an antigravity-cli mode that agy does not have before launching any agent', () => {
    const child = perigee({ config: JSON.stringify({ backends: { 'antigravity-cli': { mode: 'yolo' } } }) })

    assert.equal(child.status, 1)
    assert.match(
      child.stderr,
      /invalid config .*\/backends\/antigravity-cli\/mode must be one of accept-edits, auto, plan/,
    )
    assert.equal(child.launched(), false)
  })

  test('a match-all rule of the routes file runs every agent through agy', () => {
    const home = makeTempDir()
    writeFileSync(
      join(home, 'config.json'),
      JSON.stringify({ backends: { 'antigravity-cli': { binary: FAKE_AGY, mode: 'auto' } } }),
    )
    writeFileSync(
      join(home, 'routes.json'),
      JSON.stringify({ '*': [{ match: {}, backend: 'antigravity-cli', model: 'gemini-4-carbon' }] }),
    )
    const cwd = makeTempDir()
    writeFileSync(join(cwd, 'wf.mjs'), `${META}return await agent('hola', { model: 'haiku' })`)
    const fake = fakeAgy([recordedTurn('text')])

    const run = (flags: string[]) =>
      spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground', ...flags], {
        cwd,
        env: { ...fake.env, PERIGEE_HOME: home },
        encoding: 'utf8',
      })
    const plain = run([])
    const skipping = run(['--dangerously-skip-permissions'])

    assert.equal(plain.status, 0, plain.stderr)
    assert.equal(skipping.status, 0, skipping.stderr)
    const [first, second] = fake.calls()
    assert.equal(argAfter(first.argv, '--model'), 'gemini-4-carbon')
    assert.equal(argAfter(first.argv, '--mode'), 'auto')
    assert.ok(second.argv.includes('--dangerously-skip-permissions'))
    assert.equal(second.argv.includes('--mode'), false)
  })

  test('an --agent-timeout of Infinity does not end the agent as timeout', () => {
    const child = perigee({ flags: ['--agent-timeout', 'Infinity'], env: { FAKE_CLAUDE_DELAY_MS: '300' } })

    const ends = child.created() ? child.agentEnds() : []
    assert.ok(!ends.some((event) => event.reason === 'timeout'), JSON.stringify(ends))
  })
})
