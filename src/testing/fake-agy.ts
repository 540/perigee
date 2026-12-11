import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeTempDir } from './fake-claude.ts'

export type FakeAgyTurn = {
  lines?: string
  stderr?: string
  delayMs?: number
  hangMs?: number
  exitCode?: number
  signal?: NodeJS.Signals
}

export type FakeAgyCall = { argv: string[]; stdin: string; cwd: string; runPid: string | null }

export const FAKE_AGY = fileURLToPath(new URL('../../test/fake-agy/agy', import.meta.url))

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/antigravity-cli/', import.meta.url))

// A recording: its stdout in <name>.jsonl and its stderr, if agy wrote any, in <name>.stderr.
export const recordedTurn = (name: string, exitCode = 0): FakeAgyTurn => {
  const stderr = join(FIXTURES, `${name}.stderr`)
  return {
    lines: readFileSync(join(FIXTURES, `${name}.jsonl`), 'utf8'),
    ...(existsSync(stderr) ? { stderr: readFileSync(stderr, 'utf8') } : {}),
    exitCode,
  }
}

export const fakeAgy = (turns: FakeAgyTurn[]) => {
  const dir = makeTempDir()
  const turnsPath = join(dir, 'turns.json')
  const recordPath = join(dir, 'calls.jsonl')
  writeFileSync(turnsPath, JSON.stringify(turns))
  return {
    env: { ...process.env, FAKE_AGY_TURNS: turnsPath, FAKE_AGY_RECORD: recordPath },
    calls: (): FakeAgyCall[] =>
      (existsSync(recordPath) ? readFileSync(recordPath, 'utf8') : '')
        .trim()
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => JSON.parse(line)),
  }
}
