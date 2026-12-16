import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { agentInstructions, agentsWithStructuredOutput } from './agent-definition.ts'

describe('agentsWithStructuredOutput', () => {
  test('reads the frontmatter of an agent file with CRLF line endings', () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(
      join(cwd, '.claude', 'agents', 'rev.md'),
      '---\r\nname: rev\r\ntools: Read\r\n---\r\nReview the change\r\n',
    )

    const agents = agentsWithStructuredOutput('rev', cwd)

    assert.ok(agents !== undefined)
    assert.deepEqual(JSON.parse(agents).rev.tools, ['Read', 'StructuredOutput'])
  })

  test('reads a tools list written in YAML flow style', () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(
      join(cwd, '.claude', 'agents', 'rev.md'),
      '---\nname: rev\ntools: [Read, Grep]\n---\nReview the change\n',
    )

    const agents = agentsWithStructuredOutput('rev', cwd)

    assert.ok(agents !== undefined)
    assert.deepEqual(JSON.parse(agents).rev.tools, ['Read', 'Grep', 'StructuredOutput'])
  })

  test('drops the quotes around a tool name and the empty names of a tools list', () => {
    const cwd = makeTempDir()
    mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
    writeFileSync(join(cwd, '.claude', 'agents', 'rev.md'), '---\nname: rev\ntools: ["Read", \'Grep\',]\n---\nReview\n')

    const agents = agentsWithStructuredOutput('rev', cwd)

    assert.ok(agents !== undefined)
    assert.deepEqual(JSON.parse(agents).rev.tools, ['Read', 'Grep', 'StructuredOutput'])
  })
})

const agentFile = (text: string) => {
  const cwd = makeTempDir()
  mkdirSync(join(cwd, '.claude', 'agents'), { recursive: true })
  writeFileSync(join(cwd, '.claude', 'agents', 'rev.md'), text)
  return cwd
}

describe('agentInstructions', () => {
  test('returns the text after the closing --- line, trimmed', () => {
    const cwd = agentFile('---\nname: rev\n---  \n\n  Review the change\n\n')

    assert.equal(agentInstructions('rev', cwd), 'Review the change')
  })

  test('returns undefined when the file does not start with a --- line', () => {
    const cwd = agentFile('name: rev\n---\nReview the change\n')

    assert.equal(agentInstructions('rev', cwd), undefined)
  })

  test('returns undefined when the frontmatter is never closed', () => {
    const cwd = agentFile('---\nname: rev\nReview the change\n')

    assert.equal(agentInstructions('rev', cwd), undefined)
  })

  test('returns undefined when no agent file exists', () => {
    assert.equal(agentInstructions('rev', makeTempDir()), undefined)
  })
})

describe('agentsWithStructuredOutput frontmatter', () => {
  test('splits comma-separated tools and disallowedTools into lists and drops name', () => {
    const cwd = agentFile(
      '---\nname: rev\ntools: Read, Grep\ndisallowedTools: Bash, Write\nmodel: haiku\n---\nReview\n',
    )

    const agents = agentsWithStructuredOutput('rev', cwd)

    assert.ok(agents !== undefined)
    assert.deepEqual(JSON.parse(agents), {
      rev: {
        disallowedTools: ['Bash', 'Write'],
        model: 'haiku',
        tools: ['Read', 'Grep', 'StructuredOutput'],
        prompt: 'Review',
      },
    })
  })
})
