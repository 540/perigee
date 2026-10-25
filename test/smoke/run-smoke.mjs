import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const perigeo = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args], { encoding: 'utf8' })

const run = perigeo('run', 'test/smoke/smoke.mjs', '--budget', '20k')
process.stdout.write(run.stdout)
process.stderr.write(run.stderr)
if (run.status !== 0) throw new Error(`perigeo run terminó con código ${run.status}`)
const lines = run.stdout.trimEnd().split('\n')
const runId = lines[0]
if (!lines.at(-1).startsWith('run-end completed')) throw new Error(`watch no terminó en run-end completed: ${lines.at(-1)}`)

const runs = perigeo('runs')
process.stdout.write(runs.stdout)
const row = runs.stdout.split('\n').find((line) => line.startsWith(`${runId} `))
if (row?.split(/ {2,}/)[3] !== 'completed') throw new Error(`perigeo runs no muestra ${runId} como completed`)

const runPath = join(process.env.PERIGEO_HOME, 'runs', runId)
const impossible = readFileSync(join(runPath, 'journal.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((event) => event.type === 'agent-end' && event.label === 'imposible')
if (impossible?.output !== null || impossible.reason !== 'schema-mismatch')
  throw new Error(`smoke esperaba null con motivo schema-mismatch y el journal dice: ${JSON.stringify(impossible)}`)
