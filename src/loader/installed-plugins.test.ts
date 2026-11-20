import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { installedPlugins } from './resolve-workflow.ts'

const withRegistry = (content: string, check: () => void) => {
  const configDir = makeTempDir()
  mkdirSync(join(configDir, 'plugins'), { recursive: true })
  writeFileSync(join(configDir, 'plugins', 'installed_plugins.json'), content)
  const previous = process.env.CLAUDE_CONFIG_DIR
  process.env.CLAUDE_CONFIG_DIR = configDir
  try {
    check()
  } finally {
    if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR = previous
  }
}

describe('installedPlugins', () => {
  for (const content of [
    'null',
    '[]',
    '42',
    '{}',
    '{"plugins": null}',
    '{"plugins": {"p@m": null}}',
    '{"plugins": {"p@m": [null, 3]}}',
  ]) {
    test(`a registry holding ${content} lists no plugins`, () => {
      withRegistry(content, () => assert.deepEqual(installedPlugins('/repo'), []))
    })
  }

  test('a well-formed registry lists the user-scoped plugins', () => {
    const registry = { plugins: { 'tools@market': [{ scope: 'user', installPath: '/plugins/tools' }] } }
    withRegistry(JSON.stringify(registry), () =>
      assert.deepEqual(installedPlugins('/repo'), [{ name: 'tools', installPath: '/plugins/tools' }]),
    )
  })
})
