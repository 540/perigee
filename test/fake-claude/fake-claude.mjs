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
    runPid: process.env.PERIGEE_RUN_PID ?? null,
  }
  appendFileSync(process.env.FAKE_CLAUDE_RECORD, `${JSON.stringify(call)}\n`)
}

await sleep(Number(process.env.FAKE_CLAUDE_DELAY_MS ?? 0))
// Like the real claude when it can honour --permission-mode, the init event reports the requested mode,
// unless FAKE_CLAUDE_KEEP_MODE keeps the mode of the recording.
const args = process.argv.slice(2)
const requested = args[args.indexOf('--permission-mode') + 1]
const startedIn = (line) => {
  if (process.env.FAKE_CLAUDE_KEEP_MODE || !args.includes('--permission-mode') || !line.includes('"init"')) return line
  const event = JSON.parse(line)
  const mode = requested === 'manual' ? 'default' : requested
  if (event.type !== 'system' || event.subtype !== 'init' || event.permissionMode === mode) return line
  return JSON.stringify({ ...event, permissionMode: mode })
}
writeSync(1, readFileSync(fixture, 'utf8').split('\n').map(startedIn).join('\n'))
await sleep(Number(process.env.FAKE_CLAUDE_HOLD_MS ?? 0))
if (process.env.FAKE_CLAUDE_SIGNAL) process.kill(process.pid, process.env.FAKE_CLAUDE_SIGNAL)
process.exitCode = Number(process.env.FAKE_CLAUDE_EXIT_CODE ?? 0)
