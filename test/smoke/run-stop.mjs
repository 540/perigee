import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const perigee = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args], { encoding: 'utf8' })

const until = async (what, condition) => {
  for (let tries = 0; !condition(); tries++) {
    if (tries > 600) throw new Error(`smoke-stop: gave up waiting for ${what}`)
    await sleep(50)
  }
}

const alive = (pid) => spawnSync('kill', ['-0', String(pid)]).status === 0

const parent = spawn(process.execPath, ['dist/cli/main.js', 'run', 'test/smoke/stop.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] })
let stdout = ''
parent.stdout.setEncoding('utf8').on('data', (chunk) => {
  stdout += chunk
})
const parentExit = new Promise((resolve) => parent.on('close', resolve))
await until('the runId', () => stdout.includes('\n'))
const runId = stdout.split('\n')[0]
const runPath = join(process.env.PERIGEE_HOME, 'runs', runId)
const journal = () =>
  existsSync(join(runPath, 'journal.jsonl'))
    ? readFileSync(join(runPath, 'journal.jsonl'), 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : []
await until('agent-start', () => journal().some((event) => event.type === 'agent-start'))
const runner = JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8')).pid
const children = () => spawnSync('pgrep', ['-P', String(runner)], { encoding: 'utf8' }).stdout.trim().split('\n').filter(Boolean)
await until('the claude process', () => children().length > 0)
const claudes = children()
await sleep(2000)

const stop = perigee('stop', runId)
process.stdout.write(stop.stdout)
if (stop.status !== 0 || stop.stdout !== `run ${runId} stopped\n`)
  throw new Error(`perigee stop exited with code ${stop.status} and said: ${stop.stdout}${stop.stderr}`)
const events = journal()
const slow = events.find((event) => event.type === 'agent-end' && event.label === 'slow')
if (slow?.output !== null || slow.reason !== 'cancelled')
  throw new Error(`smoke-stop expected null with reason cancelled and the journal says: ${JSON.stringify(slow)}`)
if (!events.some((event) => event.type === 'log' && event.message === 'released'))
  throw new Error('smoke-stop: the finally did not leave the released log')
if (events.at(-1).type !== 'run-end' || events.at(-1).status !== 'stopped')
  throw new Error(`smoke-stop expected run-end stopped and the journal ends in: ${JSON.stringify(events.at(-1))}`)
const row = perigee('runs').stdout.split('\n').find((line) => line.startsWith(`${runId} `))
if (row?.split(/ {2,}/)[3] !== 'stopped') throw new Error(`perigee runs does not show ${runId} as stopped`)
await until('the claude processes to die', () => claudes.every((pid) => !alive(pid)))
await parentExit
const again = perigee('stop', runId)
if (again.status !== 0 || again.stdout !== `run ${runId} is already stopped\n`)
  throw new Error(`perigee stop on a stopped run said: ${again.stdout}${again.stderr}`)
process.stdout.write(`stop: ${claudes.length} claude process(es) dead after stopping ${runId}\n`)
