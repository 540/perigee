import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const perigee = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args], { encoding: 'utf8' })

const until = async (what, condition) => {
  for (let tries = 0; !condition(); tries++) {
    if (tries > 600) throw new Error(`smoke-stop: se agotó la espera de ${what}`)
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
await until('el runId', () => stdout.includes('\n'))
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
await until('el proceso claude', () => children().length > 0)
const claudes = children()
await sleep(2000)

const stop = perigee('stop', runId)
process.stdout.write(stop.stdout)
if (stop.status !== 0 || stop.stdout !== `run ${runId} stopped\n`)
  throw new Error(`perigee stop terminó con código ${stop.status} y dijo: ${stop.stdout}${stop.stderr}`)
const events = journal()
const lento = events.find((event) => event.type === 'agent-end' && event.label === 'lento')
if (lento?.output !== null || lento.reason !== 'cancelled')
  throw new Error(`smoke-stop esperaba null con motivo cancelled y el journal dice: ${JSON.stringify(lento)}`)
if (!events.some((event) => event.type === 'log' && event.message === 'liberado'))
  throw new Error('smoke-stop: el finally no dejó el log liberado')
if (events.at(-1).type !== 'run-end' || events.at(-1).status !== 'stopped')
  throw new Error(`smoke-stop esperaba run-end stopped y el journal acaba en: ${JSON.stringify(events.at(-1))}`)
const row = perigee('runs').stdout.split('\n').find((line) => line.startsWith(`${runId} `))
if (row?.split(/ {2,}/)[3] !== 'stopped') throw new Error(`perigee runs no muestra ${runId} como stopped`)
await until('que mueran los claude', () => claudes.every((pid) => !alive(pid)))
await parentExit
const again = perigee('stop', runId)
if (again.status !== 0 || again.stdout !== `run ${runId} is already stopped\n`)
  throw new Error(`perigee stop sobre una ejecución parada dijo: ${again.stdout}${again.stderr}`)
process.stdout.write(`stop: ${claudes.length} proceso(s) claude muertos tras parar ${runId}\n`)
