import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { readJournal } from '../journal/run-directory.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { MAIN } from '../testing/prepared-runs.ts'
import { agentTimeout, backendConcurrency, configErrors, permissionMode } from './__cases__/config.cases.ts'

const META = "export const meta = { name: 'wf', description: 'workflow de prueba' }\n"
const FAKE_CLAUDE = fileURLToPath(new URL('../../test/fake-claude/claude', import.meta.url))
const FORBIDDEN = ['Workflow', 'ScheduleWakeup', 'CronCreate', 'CronDelete', 'RemoteTrigger']
const TWO_AGENTS = "return await parallel([() => agent('uno'), () => agent('dos')])"

type Perigeo = {
  config?: string
  flags?: string[]
  body?: string
  env?: Record<string, string>
  home?: string
  command?: string[]
}

const perigeo = ({
  config,
  flags = [],
  body = "return await agent('hola')",
  env = {},
  home = makeTempDir(),
  command,
}: Perigeo) => {
  if (config !== undefined) writeFileSync(join(home, 'config.json'), config)
  const cwd = makeTempDir()
  writeFileSync(join(cwd, 'wf.mjs'), META + body)
  const fake = fakeClaude(env)
  const child = spawnSync(process.execPath, [MAIN, ...(command ?? ['run', './wf.mjs']), '--foreground', ...flags], {
    cwd,
    env: { ...fake.env, PERIGEO_HOME: home },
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
      const child = perigeo({
        config: claudeConfig(optional('concurrency', c.fileValue)),
        flags: flagIf('--concurrency', c.flagValue),
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().backends['claude-cli'].concurrency, c.effective)
    })
  }

  for (const c of agentTimeout.cases) {
    test(`${c.id}: agent timeout ${c.fileValue} in the file and ${c.flagValue} by flag is ${c.effective} minutes`, () => {
      const child = perigeo({
        config: JSON.stringify(optional('agentTimeoutMinutes', c.fileValue)),
        flags: flagIf('--agent-timeout', c.flagValue),
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().agentTimeoutMinutes, c.effective)
    })
  }

  for (const c of permissionMode.cases) {
    test(`${c.id}: permission mode ${c.fileValue} in the file with skip flag ${c.skipPermissionsFlag} is ${c.effective}`, () => {
      const child = perigeo({
        config: claudeConfig(optional('permissionMode', c.fileValue)),
        flags: c.skipPermissionsFlag ? ['--dangerously-skip-permissions'] : [],
      })

      assert.equal(child.status, 0, child.stderr)
      assert.equal(child.effective().backends['claude-cli'].permissionMode, c.effective)
      assert.equal(argAfter(child.calls()[0].argv, '--permission-mode'), c.effective)
    })
  }

  for (const c of configErrors.cases) {
    test(`${c.id}: config file ${c.fileContent} exits ${c.exitCode} before launching any agent`, () => {
      const child = perigeo({ config: c.fileContent === 'missing-file' ? undefined : c.fileContent })

      assert.equal(child.status, c.exitCode)
      if (c.errorContains === null) assert.equal(child.stderr, '')
      else assert.match(child.stderr, new RegExp(`invalid config .*${c.errorContains}`))
      assert.equal(child.launched(), c.exitCode === 0)
      assert.equal(child.created(), c.exitCode === 0)
    })
  }

  test('records the defaults as the effective config when there is no file', () => {
    const child = perigeo({})

    assert.deepEqual(child.effective(), {
      defaultBackend: 'claude-cli',
      backends: {
        'claude-cli': {
          binary: 'claude',
          auth: 'subscription',
          concurrency: 6,
          permissionMode: 'acceptEdits',
          disallowedTools: FORBIDDEN,
          model: null,
        },
      },
      maxConcurrency: 16,
      maxAgents: 1000,
      agentTimeoutMinutes: 60,
    })
  })

  test('records and applies every key of the file', () => {
    const child = perigeo({
      config: JSON.stringify({
        defaultBackend: 'claude-cli',
        backends: {
          'claude-cli': {
            binary: FAKE_CLAUDE,
            auth: 'api-key',
            concurrency: 2,
            permissionMode: 'plan',
            disallowedTools: ['Bash', 'Workflow'],
            model: 'sonnet',
          },
        },
        maxConcurrency: 3,
        maxAgents: 5,
        agentTimeoutMinutes: 10,
      }),
      env: { PATH: String(process.env.PATH) },
    })

    assert.equal(child.status, 0, child.stderr)
    assert.deepEqual(child.effective(), {
      defaultBackend: 'claude-cli',
      backends: {
        'claude-cli': {
          binary: FAKE_CLAUDE,
          auth: 'api-key',
          concurrency: 2,
          permissionMode: 'plan',
          disallowedTools: [...FORBIDDEN, 'Bash'],
          model: 'sonnet',
        },
      },
      maxConcurrency: 3,
      maxAgents: 5,
      agentTimeoutMinutes: 10,
    })
    const { argv } = child.calls()[0]
    assert.deepEqual(argv.slice(argv.indexOf('--disallowedTools') + 1, argv.indexOf('--model')), [...FORBIDDEN, 'Bash'])
    assert.equal(argAfter(argv, '--model'), 'sonnet')
  })

  test('the --model flag overrides the default model of the file but not the model of the call', () => {
    const child = perigeo({
      config: claudeConfig({ model: 'sonnet' }),
      flags: ['--model', 'haiku'],
      body: "return [await agent('sin modelo'), await agent('con modelo', { model: 'opus' })]",
    })

    assert.deepEqual(
      child.calls().map((call) => argAfter(call.argv, '--model')),
      ['haiku', 'opus'],
    )
  })

  test('the claude -p concurrency limits the agents running at once', () => {
    const child = perigeo({ body: TWO_AGENTS, flags: ['--concurrency', '1'], env: { FAKE_CLAUDE_DELAY_MS: '300' } })

    assert.ok(Math.max(...child.agentEnds().map((event) => Number(event.durationMs))) >= 600)
  })

  test('the global concurrency limits the agents running at once', () => {
    const child = perigeo({
      body: TWO_AGENTS,
      config: JSON.stringify({ maxConcurrency: 1 }),
      env: { FAKE_CLAUDE_DELAY_MS: '300' },
    })

    assert.ok(Math.max(...child.agentEnds().map((event) => Number(event.durationMs))) >= 600)
  })

  test('the agent timeout ends the agent with null and reason timeout', () => {
    const child = perigeo({ flags: ['--agent-timeout', '0.001'], env: { FAKE_CLAUDE_DELAY_MS: '2000' } })

    assert.equal(child.stdout, 'null\n')
    assert.equal(child.agentEnds()[0].reason, 'timeout')
  })

  test('the agent limit of the file fails the run past it', () => {
    const child = perigeo({
      body: "await agent('uno')\nreturn await agent('dos')",
      config: JSON.stringify({ maxAgents: 1 }),
    })

    assert.match(child.stderr, /at most 1 agents/)
    assert.equal(child.status, 1)
  })

  test('rejects a non positive --concurrency before launching any agent', () => {
    const child = perigeo({ flags: ['--concurrency', '0'] })

    assert.match(child.stderr, /--concurrency expects a positive number: 0/)
    assert.equal(child.launched(), false)
  })

  test('resume reads the config again and re-runs the agents whose default model changed', () => {
    const first = perigeo({ config: claudeConfig({ model: 'sonnet' }), body: "return await agent('hola')" })
    const resumeWith = (model: string) =>
      perigeo({ home: first.home, config: claudeConfig({ model }), command: ['resume', first.runId()] })

    const same = resumeWith('sonnet')
    assert.equal(same.launched(), false)
    assert.equal(same.agentEnds().at(-1)?.cached, true)

    const changed = resumeWith('opus')
    assert.equal(argAfter(changed.calls()[0].argv, '--model'), 'opus')
    assert.equal(changed.agentEnds().at(-1)?.cached, undefined)
    assert.equal(changed.effective().backends['claude-cli'].model, 'opus')
  })

  test('resume validates the config before launching any agent', () => {
    const first = perigeo({})
    const resumed = perigeo({ home: first.home, config: '{"foo":1}', command: ['resume', first.runId()] })

    assert.match(resumed.stderr, /invalid config .*foo/)
    assert.equal(resumed.launched(), false)
  })
})
