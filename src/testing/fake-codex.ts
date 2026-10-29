import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { makeTempDir } from './fake-claude.ts'

export type FakeCodexTurn = { events: object[]; delayMs?: number; exitCode?: number }

export type FakeCodexCall = { argv: string[]; stdin: string; cwd: string; runPid: string | null }

export const FAKE_CODEX = fileURLToPath(new URL('../../test/fake-codex/codex', import.meta.url))

export const codexTurn = (threadId: string, message: string, usage = { input_tokens: 10, output_tokens: 2 }) => ({
  events: [
    { type: 'thread.started', thread_id: threadId },
    { type: 'turn.started' },
    { type: 'item.completed', item: { id: 'item_0', type: 'agent_message', text: message } },
    { type: 'turn.completed', usage },
  ],
})

export const fakeCodex = (turns: FakeCodexTurn[]) => {
  const dir = makeTempDir()
  const turnsPath = join(dir, 'turns.json')
  const recordPath = join(dir, 'calls.jsonl')
  writeFileSync(turnsPath, JSON.stringify(turns))
  return {
    env: { ...process.env, FAKE_CODEX_TURNS: turnsPath, FAKE_CODEX_RECORD: recordPath },
    calls: (): FakeCodexCall[] =>
      readFileSync(recordPath, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
  }
}
