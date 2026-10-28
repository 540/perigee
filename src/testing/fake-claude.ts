import { mkdtempSync, readFileSync, realpathSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export type FakeClaudeCall = {
  argv: string[]
  stdin: string
  cwd: string
  pid: number
  apiKey: string | null
  authToken: string | null
  runPid: string | null
}

const fakeClaudeDir = fileURLToPath(new URL('../../test/fake-claude', import.meta.url))

export const claudeFixture = (name: string) =>
  fileURLToPath(new URL(`../../test/fixtures/claude-cli/${name}`, import.meta.url))

export const recordedEvents = (name: string) =>
  readFileSync(claudeFixture(name), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))

export const makeTempDir = () => realpathSync(mkdtempSync(join(tmpdir(), 'perigeo-')))

export const fakeClaude = (overrides: Record<string, string> = {}) => {
  const recordPath = join(makeTempDir(), 'calls.jsonl')
  const { ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, ...inherited } = process.env
  return {
    env: {
      ...inherited,
      PATH: `${fakeClaudeDir}${delimiter}${process.env.PATH}`,
      FAKE_CLAUDE_RECORD: recordPath,
      ...overrides,
    },
    calls: (): FakeClaudeCall[] =>
      readFileSync(recordPath, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
  }
}
