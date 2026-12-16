import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { agentsWithStructuredOutput } from './agent-definition.ts'

describe('agentsWithStructuredOutput', () => {
  test('reads the frontmatter of an agent file with CRLF line endings', () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(
      join(cwd, '.claude', 'agents', 'rev.md'),
      '---\r\nname: rev\r\ntools: Read\r\n---\r\nRevisa el cambio\r\n',
    )

    const agents = agentsWithStructuredOutput('rev', cwd)

    assert.ok(agents !== undefined)
    assert.deepEqual(JSON.parse(agents).rev.tools, ['Read', 'StructuredOutput'])
  })
})
