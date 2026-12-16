import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const perigee = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args], { encoding: 'utf8' })

const run = perigee('run', 'test/smoke/smoke.mjs', '--budget', '20k')
process.stdout.write(run.stdout)
process.stderr.write(run.stderr)
if (run.status !== 0) throw new Error(`perigee run terminó con código ${run.status}`)
const lines = run.stdout.trimEnd().split('\n')
const runId = lines[0]
if (!lines.at(-1).startsWith('run-end completed')) throw new Error(`watch no terminó en run-end completed: ${lines.at(-1)}`)

const runs = perigee('runs')
process.stdout.write(runs.stdout)
const row = runs.stdout.split('\n').find((line) => line.startsWith(`${runId} `))
if (row?.split(/ {2,}/)[3] !== 'completed') throw new Error(`perigee runs no muestra ${runId} como completed`)

const runPath = join(process.env.PERIGEE_HOME, 'runs', runId)
const impossible = readFileSync(join(runPath, 'journal.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((event) => event.type === 'agent-end' && event.label === 'imposible')
if (impossible?.output !== null || impossible.reason !== 'schema-mismatch')
  throw new Error(`smoke esperaba null con motivo schema-mismatch y el journal dice: ${JSON.stringify(impossible)}`)

const effective = JSON.parse(readFileSync(join(runPath, 'run.json'), 'utf8')).effectiveConfig
const claude = effective.backends['claude-cli']
if (claude.auth !== 'subscription' || claude.model !== 'haiku' || claude.concurrency !== 2 || effective.agentTimeoutMinutes !== 10)
  throw new Error(`smoke esperaba la configuración de config.json en run.json y encontró: ${JSON.stringify(effective)}`)
const byDefault = readFileSync(join(runPath, 'journal.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((event) => event.type === 'agent-end' && event.label === 'modelo-por-defecto')
const init = readFileSync(join(runPath, 'agents', `${byDefault.agentId}.jsonl`), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((event) => event.type === 'system' && event.subtype === 'init')
if (!init.model.includes('haiku')) throw new Error(`smoke esperaba el modelo por defecto haiku de config.json y claude usó: ${init.model}`)
