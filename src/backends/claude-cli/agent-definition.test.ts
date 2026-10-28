import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'
import { claudeFixture, fakeClaude, makeTempDir } from '../../testing/fake-claude.ts'
import { ClaudeCliBackend } from './claude-cli-backend.ts'

const SCHEMA = { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] }

const RESEARCHER = [
  '---',
  'name: researcher',
  'description: Analiza tickets de Jira',
  'tools: Read, Write, Grep, Glob, Bash',
  'model: opus',
  '---',
  '',
  '# Research Subagent',
  '',
  'Analiza el ticket.',
].join('\n')

const writeAgent = (dir: string, name: string, text: string) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, `${name}.md`), text)
}

const valueAfter = (argv: string[], flag: string) => {
  const index = argv.indexOf(flag)
  return index === -1 ? undefined : argv[index + 1]
}

describe('agent() with agentType and schema over claude -p', () => {
  const originalEnv = process.env
  let fake: ReturnType<typeof fakeClaude>
  let repo: string
  let configDir: string

  beforeEach(() => {
    repo = makeTempDir()
    configDir = makeTempDir()
    fake = fakeClaude({ FAKE_CLAUDE_FIXTURE: claudeFixture('schema-success.jsonl'), CLAUDE_CONFIG_DIR: configDir })
    process.env = fake.env
  })

  afterEach(() => {
    process.env = originalEnv
  })

  const agentsArg = async (request: { agentType: string; schema?: object }) => {
    await new ClaudeCliBackend().run({ prompt: 'hola', cwd: repo, ...request })
    const agents = valueAfter(fake.calls()[0].argv, '--agents')
    return agents === undefined ? undefined : JSON.parse(agents)
  }

  test('redefines a project agent that lists its tools with StructuredOutput added, keeping its prompt and model', async () => {
    writeAgent(join(repo, '.claude', 'agents'), 'researcher', RESEARCHER)

    assert.deepEqual(await agentsArg({ agentType: 'researcher', schema: SCHEMA }), {
      researcher: {
        description: 'Analiza tickets de Jira',
        tools: ['Read', 'Write', 'Grep', 'Glob', 'Bash', 'StructuredOutput'],
        model: 'opus',
        prompt: '# Research Subagent\n\nAnaliza el ticket.',
      },
    })
    assert.equal(valueAfter(fake.calls()[0].argv, '--agent'), 'researcher')
  })

  test('keeps a list field of the frontmatter as a list', async () => {
    writeAgent(
      join(repo, '.claude', 'agents'),
      'launcher',
      '---\nname: launcher\ndescription: Calienta el dispositivo\ntools: Read, Bash\nskills:\n  - agent-device\n---\nArranca.',
    )

    assert.deepEqual((await agentsArg({ agentType: 'launcher', schema: SCHEMA })).launcher.skills, ['agent-device'])
  })

  test('leaves an agent without a tools list as it is, since it already has StructuredOutput', async () => {
    writeAgent(join(repo, '.claude', 'agents'), 'implementer', '---\nname: implementer\nmodel: opus\n---\nImplementa.')

    assert.equal(await agentsArg({ agentType: 'implementer', schema: SCHEMA }), undefined)
  })

  test('leaves the agent as it is when the call has no schema', async () => {
    writeAgent(join(repo, '.claude', 'agents'), 'researcher', RESEARCHER)

    assert.equal(await agentsArg({ agentType: 'researcher' }), undefined)
  })

  test('leaves an agent that already lists StructuredOutput as it is', async () => {
    writeAgent(
      join(repo, '.claude', 'agents'),
      'researcher',
      RESEARCHER.replace('tools: Read', 'tools: StructuredOutput, Read'),
    )

    assert.equal(await agentsArg({ agentType: 'researcher', schema: SCHEMA }), undefined)
  })

  test('finds a user agent when the repo does not define it', async () => {
    writeAgent(join(configDir, 'agents'), 'researcher', RESEARCHER)

    assert.ok(
      (await agentsArg({ agentType: 'researcher', schema: SCHEMA })).researcher.tools.includes('StructuredOutput'),
    )
  })

  test('finds a plugin agent named plugin:agent in the plugin install path', async () => {
    const installPath = makeTempDir()
    writeAgent(join(installPath, 'agents'), 'researcher', RESEARCHER)
    mkdirSync(join(configDir, 'plugins'), { recursive: true })
    writeFileSync(
      join(configDir, 'plugins', 'installed_plugins.json'),
      JSON.stringify({ plugins: { 'acme-mobile@marketplace': [{ scope: 'user', installPath }] } }),
    )

    const agents = await agentsArg({ agentType: 'acme-mobile:researcher', schema: SCHEMA })

    assert.ok(agents['acme-mobile:researcher'].tools.includes('StructuredOutput'))
  })

  test('passes no --agents when the agent file is not found', async () => {
    assert.equal(await agentsArg({ agentType: 'missing', schema: SCHEMA }), undefined)
  })
})
