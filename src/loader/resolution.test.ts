import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { workflowResolution } from './__cases__/resolution.cases.ts'

const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))

const ERRORS = { 'not-found': /workflow not found/, ambiguous: /ambiguous workflow/ }

type Plugin = { name: string; scope?: string; projectPath?: string; workflows: Record<string, string> }

const writeWorkflow = (path: string, body: string, meta = "{ name: 'wf', description: 'd' }") => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `export const meta = ${meta}\n${body}`)
}

const setup = ({
  repoWorkflows = {},
  plugins = [],
}: {
  repoWorkflows?: Record<string, string>
  plugins?: Plugin[]
}) => {
  const repo = makeTempDir()
  const configDir = makeTempDir()
  for (const [file, body] of Object.entries(repoWorkflows)) writeWorkflow(join(repo, file), body)
  const registry = Object.fromEntries(
    plugins.map(({ name, scope = 'user', projectPath, workflows }) => {
      const installPath = join(configDir, 'plugins', 'cache', name)
      for (const [file, body] of Object.entries(workflows)) writeWorkflow(join(installPath, 'workflows', file), body)
      return [`${name}@market`, [{ scope, projectPath, installPath }]]
    }),
  )
  mkdirSync(join(configDir, 'plugins'), { recursive: true })
  writeFileSync(join(configDir, 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: registry }))
  const perigeeHome = makeTempDir()
  const fake = fakeClaude({ CLAUDE_CONFIG_DIR: configDir, PERIGEE_HOME: perigeeHome })
  const perigee = (args: string[], cwd = repo) =>
    spawnSync(process.execPath, [MAIN, ...args], { cwd, env: fake.env, encoding: 'utf8' })
  return { repo, configDir, perigeeHome, perigee, calls: fake.calls }
}

const returning = (value: string) => `return ${JSON.stringify(value)}`

describe('workflow resolution', () => {
  for (const c of workflowResolution.cases) {
    test(`${c.id}: ${c.requested} with inRepo=${c.inRepo} inPlugins=${c.inPlugins} resolves to ${c.resolvesTo}`, () => {
      const pluginNames = c.inPlugins === 'none' ? [] : c.inPlugins.split('+')
      const { perigee } = setup({
        repoWorkflows: {
          'wf/smoke.mjs': returning('./wf/smoke.mjs'),
          ...(c.inRepo ? { '.claude/workflows/implement.mjs': returning('repo') } : {}),
        },
        plugins: pluginNames.map((name) => ({ name, workflows: { 'implement.mjs': returning(`${name}:implement`) } })),
      })

      const child = perigee(['run', c.requested, '--foreground'])

      assert.equal(child.stdout, c.resolvesTo === null ? '' : `${c.resolvesTo}\n`)
      if (c.error === null) assert.equal(child.status, 0)
      else {
        assert.match(child.stderr, ERRORS[c.error])
        assert.equal(child.status, 1)
      }
    })
  }

  test('ambiguous error lists every namespaced candidate', () => {
    const { perigee } = setup({
      plugins: ['acme-shop', 'acme-mobile'].map((name) => ({ name, workflows: { 'implement.mjs': returning(name) } })),
    })

    const { stderr } = perigee(['run', 'implement', '--foreground'])

    assert.match(stderr, /acme-shop:implement/)
    assert.match(stderr, /acme-mobile:implement/)
  })

  test('ignores plugins installed for another project', () => {
    const { perigee } = setup({
      plugins: [
        {
          name: 'acme-shop',
          scope: 'project',
          projectPath: '/elsewhere',
          workflows: { 'implement.mjs': returning('x') },
        },
      ],
    })

    assert.match(perigee(['run', 'implement', '--foreground']).stderr, /workflow not found/)
  })

  test('uses plugins installed for the target project', () => {
    const repo = makeTempDir()
    const { perigee } = setup({
      plugins: [
        { name: 'acme-shop', scope: 'project', projectPath: repo, workflows: { 'implement.mjs': returning('x') } },
      ],
    })

    assert.equal(perigee(['run', 'implement', '--foreground', '--cwd', repo]).stdout, 'x\n')
  })

  test('reads the workflow from its location on every launch', () => {
    const { repo, perigee } = setup({ repoWorkflows: { '.claude/workflows/implement.mjs': returning('v1') } })
    assert.equal(perigee(['run', 'implement', '--foreground']).stdout, 'v1\n')

    writeWorkflow(join(repo, '.claude/workflows/implement.mjs'), returning('v2'))

    assert.equal(perigee(['run', 'implement', '--foreground']).stdout, 'v2\n')
  })
})

describe('run directory of a workflow resolved by name', () => {
  const body = "return 'ångström ✓'"
  const origins = [
    { origin: 'repo', workflowPath: (repo: string) => join(repo, '.claude/workflows/implement.mjs'), plugins: [] },
    {
      origin: 'plugin',
      workflowPath: (_repo: string, configDir: string) =>
        join(configDir, 'plugins/cache/acme-shop/workflows/implement.mjs'),
      plugins: [{ name: 'acme-shop', workflows: { 'implement.mjs': body } }],
    },
  ]
  for (const { origin, workflowPath, plugins } of origins) {
    test(`${origin} workflow leaves its resolved path, sha256 and exact copy`, () => {
      const { repo, configDir, perigeeHome, perigee } = setup({
        repoWorkflows: origin === 'repo' ? { '.claude/workflows/implement.mjs': body } : {},
        plugins,
      })
      const path = workflowPath(repo, configDir)

      assert.equal(perigee(['run', 'implement', '--foreground']).status, 0)

      const [runId] = readdirSync(join(perigeeHome, 'runs'))
      const runDir = join(perigeeHome, 'runs', runId)
      const original = readFileSync(path)
      const run = JSON.parse(readFileSync(join(runDir, 'run.json'), 'utf8'))
      assert.equal(run.scriptPath, path)
      assert.equal(run.scriptHash, createHash('sha256').update(original).digest('hex'))
      assert.deepEqual(readFileSync(join(runDir, 'script.mjs')), original)
    })
  }
})

describe('perigee run --cwd', () => {
  test('resolves against the given repo and launches agents there', () => {
    const { repo, perigee, calls } = setup({
      repoWorkflows: { '.claude/workflows/implement.mjs': "return await agent('hola')" },
    })
    const elsewhere = makeTempDir()

    const child = perigee(['run', 'implement', '--cwd', relative(elsewhere, repo), '--foreground'], elsewhere)

    assert.equal(child.status, 0)
    assert.equal(calls()[0].cwd, repo)
  })
})

describe('perigee list', () => {
  test('skips contract tests that live next to the workflows', () => {
    const { repo, perigee } = setup({ repoWorkflows: { '.claude/workflows/implement.mjs': 'return 1' } })
    writeFileSync(join(repo, '.claude/workflows/implement.test.mjs'), "import test from 'node:test'\n")

    const child = perigee(['list'])

    assert.equal(child.stdout, 'implement  [repo]\n  description: d\n')
    assert.equal(child.status, 0)
  })

  test('shows name, origin, description and whenToUse of each workflow', () => {
    const { repo, configDir, perigee } = setup({})
    writeWorkflow(
      join(repo, '.claude/workflows/implement.mjs'),
      'return 1',
      "{ name: 'implement', description: 'Implementa un ticket', whenToUse: 'args: { ticket }' }",
    )
    const installPath = join(configDir, 'plugins', 'cache', 'acme-shop')
    writeWorkflow(join(installPath, 'workflows', 'review.mjs'), 'return 1', "{ name: 'review', description: 'Review' }")
    writeFileSync(
      join(configDir, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ plugins: { 'acme-shop@market': [{ scope: 'user', installPath }] } }),
    )

    const child = perigee(['list'])

    assert.equal(
      child.stdout,
      [
        'implement  [repo]',
        '  description: Implementa un ticket',
        '  whenToUse: args: { ticket }',
        'acme-shop:review  [acme-shop]',
        '  description: Review',
        '',
      ].join('\n'),
    )
    assert.equal(child.status, 0)
  })
})
