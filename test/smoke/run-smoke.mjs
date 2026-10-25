import { spawnSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const env = { ...process.env, PERIGEO_HOME: mkdtempSync(join(tmpdir(), 'perigeo-smoke-')) }
const perigeo = (...args) => spawnSync(process.execPath, ['dist/cli/main.js', ...args], { env, encoding: 'utf8' })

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
