import { appendFileSync, existsSync, readFileSync, writeSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const stdin = readFileSync(0, 'utf8')
const record = process.env.FAKE_AGY_RECORD
const index = existsSync(record) ? readFileSync(record, 'utf8').trim().split('\n').length : 0
const call = {
  argv: process.argv.slice(2),
  stdin,
  cwd: process.cwd(),
  runPid: process.env.PERIGEE_RUN_PID ?? null,
}
appendFileSync(record, `${JSON.stringify(call)}\n`)

const turns = JSON.parse(readFileSync(process.env.FAKE_AGY_TURNS, 'utf8'))
const turn = turns[Math.min(index, turns.length - 1)]
// A turn with steps writes them one by one, delayMs apart, as agy streams them.
for (const line of (turn.lines ?? '').split('\n').filter((line) => line !== '')) {
  writeSync(1, `${line}\n`)
  await sleep(turn.delayMs ?? 0)
}
if (turn.stderr) writeSync(2, turn.stderr)
await sleep(turn.hangMs ?? 0)
if (turn.signal) process.kill(process.pid, turn.signal)
process.exitCode = turn.exitCode ?? 0
