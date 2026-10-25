import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = process.env.PERIGEO_HOME ?? mkdtempSync(join(tmpdir(), 'perigeo-smoke-'))
const cli = spawnSync('node', ['dist/cli/main.js', 'run', 'test/smoke/smoke.mjs', '--foreground', '--budget', '20k'], {
  stdio: 'inherit',
  env: { ...process.env, PERIGEO_HOME: home },
})
const runs = join(home, 'runs')
const runId = readdirSync(runs)
  .filter((id) => id.startsWith('smoke-'))
  .sort()
  .at(-1)
const run = JSON.parse(readFileSync(join(runs, runId, 'run.json'), 'utf8'))
const impossible = readFileSync(join(runs, runId, 'journal.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line))
  .find((event) => event.type === 'agent-end' && event.label === 'imposible')

if (cli.status !== 0) throw new Error(`smoke: perigeo terminó con código ${cli.status}`)
if (impossible?.output !== null || impossible.reason !== 'schema-mismatch')
  throw new Error(`smoke esperaba null con motivo schema-mismatch y el journal dice: ${JSON.stringify(impossible)}`)
if (run.status !== 'completed') throw new Error(`smoke esperaba la ejecución completed y quedó ${run.status}`)
console.log(`smoke ok: ${join(runs, runId)}`)
