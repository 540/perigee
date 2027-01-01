import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeTempDir } from './fake-claude.ts'

export type FakeOpencodeTurn = { events?: object[]; lines?: string; delayMs?: number; exitCode?: number }

export type FakeOpencodeCall = {
  argv: string[]
  stdin: string
  cwd: string
  pwd: string | null
  runPid: string | null
  config: string | null
  instructionFiles: Record<string, string>
}

export const FAKE_OPENCODE = fileURLToPath(new URL('../../test/fake-opencode/opencode', import.meta.url))

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/opencode-cli/', import.meta.url))

export const recordedTurn = (name: string, exitCode = 0): FakeOpencodeTurn => ({
  lines: readFileSync(join(FIXTURES, `${name}.jsonl`), 'utf8'),
  exitCode,
})

export const opencodeTurn = (
  sessionId: string,
  text: string,
  tokens = { input: 10, output: 2, reasoning: 0, cache: { read: 0, write: 0 } },
  cost = 0,
): FakeOpencodeTurn => ({
  events: [
    { type: 'step_start', sessionID: sessionId, part: { type: 'step-start' } },
    { type: 'text', sessionID: sessionId, part: { type: 'text', text } },
    { type: 'step_finish', sessionID: sessionId, part: { type: 'step-finish', reason: 'stop', cost, tokens } },
  ],
})

export const fakeOpencode = (turns: FakeOpencodeTurn[]) => {
  const dir = makeTempDir()
  const turnsPath = join(dir, 'turns.json')
  const recordPath = join(dir, 'calls.jsonl')
  writeFileSync(turnsPath, JSON.stringify(turns))
  return {
    env: { ...process.env, FAKE_OPENCODE_TURNS: turnsPath, FAKE_OPENCODE_RECORD: recordPath },
    calls: (): FakeOpencodeCall[] =>
      readFileSync(recordPath, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
  }
}
