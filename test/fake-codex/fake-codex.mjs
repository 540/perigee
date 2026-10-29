import { appendFileSync, existsSync, readFileSync, writeSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const stdin = readFileSync(0, 'utf8')
const record = process.env.FAKE_CODEX_RECORD
const index = existsSync(record) ? readFileSync(record, 'utf8').trim().split('\n').length : 0
const call = { argv: process.argv.slice(2), stdin, cwd: process.cwd(), runPid: process.env.PERIGEO_RUN_PID ?? null }
appendFileSync(record, `${JSON.stringify(call)}\n`)

const turns = JSON.parse(readFileSync(process.env.FAKE_CODEX_TURNS, 'utf8'))
const turn = turns[Math.min(index, turns.length - 1)]
await sleep(turn.delayMs ?? 0)
writeSync(1, turn.events.map((event) => JSON.stringify(event)).join('\n'))
process.exitCode = turn.exitCode ?? 0
