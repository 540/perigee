import { appendFileSync, readFileSync, writeSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const fixture = process.env.FAKE_CLAUDE_FIXTURE ?? new URL('../fixtures/claude-cli/text-success.jsonl', import.meta.url)
const stdin = readFileSync(0, 'utf8')

if (process.env.FAKE_CLAUDE_RECORD) {
  const call = {
    argv: process.argv.slice(2),
    stdin,
    cwd: process.cwd(),
    pid: process.pid,
    apiKey: process.env.ANTHROPIC_API_KEY ?? null,
    authToken: process.env.ANTHROPIC_AUTH_TOKEN ?? null,
    runPid: process.env.PERIGEO_RUN_PID ?? null,
  }
  appendFileSync(process.env.FAKE_CLAUDE_RECORD, `${JSON.stringify(call)}\n`)
}

await sleep(Number(process.env.FAKE_CLAUDE_DELAY_MS ?? 0))
writeSync(1, readFileSync(fixture))
if (process.env.FAKE_CLAUDE_SIGNAL) process.kill(process.pid, process.env.FAKE_CLAUDE_SIGNAL)
process.exitCode = Number(process.env.FAKE_CLAUDE_EXIT_CODE ?? 0)
