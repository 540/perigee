import { execFile } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, promisify } from 'node:util'
import { readJournal } from '../journal/run-directory.ts'
import { compare, formatTable, locateClaudeCodeRun, observeClaudeCode, observePerigee } from './compare.ts'

const run = promisify(execFile)
const REFERENCE = fileURLToPath(new URL('../../test/differential/reference.mjs', import.meta.url))
const FIXTURES = fileURLToPath(new URL('../../test/fixtures/differential', import.meta.url))
const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))
const ARGS = '{"items":["x","y"]}'
const TIMEOUT_MS = 10 * 60 * 1000

const parseLines = (text: string) =>
  text
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))

const orchestratorPrompt = (work: string) =>
  [
    'Haz exactamente esto, sin nada más:',
    `1. Llama a la herramienta Workflow con scriptPath '${join(work, 'reference.mjs')}' y args ${ARGS}. Espera a que termine.`,
    `2. Después llama a la herramienta Workflow con scriptPath '${join(work, 'resumed.mjs')}', los mismos args y resumeFromRunId igual al Run ID de la primera ejecución. Espera a que termine.`,
    '3. Responde solo con el Run ID.',
  ].join('\n')

const claudeCodeSide = async (work: string) => {
  const launched = run(
    'claude',
    ['-p', '--model', 'haiku', '--output-format', 'stream-json', '--verbose', orchestratorPrompt(work)],
    {
      cwd: work,
      env: { ...process.env, CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS: '0' },
      maxBuffer: 64 * 1024 * 1024,
      timeout: TIMEOUT_MS,
    },
  )
  launched.child.stdin?.end()
  const stream = parseLines((await launched).stdout)
  const { journalPath, statePath } = locateClaudeCodeRun(stream)
  return { stream, journalPath, statePath }
}

const perigeeSide = async (work: string, home: string) => {
  const options = { cwd: work, env: { ...process.env, PERIGEE_HOME: home }, timeout: TIMEOUT_MS }
  await run(process.execPath, [MAIN, 'run', './reference.mjs', '--foreground', '--args', ARGS], options)
  const [runId] = readdirSync(join(home, 'runs'))
  await run(process.execPath, [MAIN, 'resume', runId, '--script', './resumed.mjs'], options)
  return join(home, 'runs', runId, 'journal.jsonl')
}

type Sides = { claudeCode: Awaited<ReturnType<typeof claudeCodeSide>>; perigeeJournal: string }

const record = ({ claudeCode, perigeeJournal }: Sides) => {
  mkdirSync(join(FIXTURES, 'claude-code'), { recursive: true })
  mkdirSync(join(FIXTURES, 'perigee'), { recursive: true })
  copyFileSync(claudeCode.journalPath, join(FIXTURES, 'claude-code', 'journal.jsonl'))
  copyFileSync(claudeCode.statePath, join(FIXTURES, 'claude-code', 'run.json'))
  const turns = claudeCode.stream.filter((event) => ['assistant', 'user', 'result'].includes(event.type))
  writeFileSync(
    join(FIXTURES, 'claude-code', 'stream.jsonl'),
    turns.map((event) => `${JSON.stringify(event)}\n`).join(''),
  )
  copyFileSync(perigeeJournal, join(FIXTURES, 'perigee', 'journal.jsonl'))
}

const differential = async ({ recording }: { recording: boolean }) => {
  const work = mkdtempSync(join(tmpdir(), 'perigee-differential-'))
  const home = mkdtempSync(join(tmpdir(), 'perigee-home-'))
  try {
    const source = readFileSync(REFERENCE, 'utf8')
    writeFileSync(join(work, 'reference.mjs'), source)
    writeFileSync(join(work, 'resumed.mjs'), source.replace('Resume en una frase', 'Resume en dos palabras'))
    const sides = await Promise.allSettled([claudeCodeSide(work), perigeeSide(work, home)])
    const [claudeCode, perigeeJournal] = sides.map((side) => {
      if (side.status === 'rejected') throw side.reason
      return side.value
    }) as [Sides['claudeCode'], string]
    if (recording) record({ claudeCode, perigeeJournal })
    const rows = compare(
      observeClaudeCode(readJournal(claudeCode.journalPath), JSON.parse(readFileSync(claudeCode.statePath, 'utf8'))),
      observePerigee(readJournal(perigeeJournal)),
    )
    process.stdout.write(`${formatTable(rows)}\n`)
    return rows.every((row) => row.outcome === 'ok')
  } finally {
    rmSync(work, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
}

const { values } = parseArgs({ options: { record: { type: 'boolean' } } })
differential({ recording: values.record === true }).then(
  (matches) => {
    process.exitCode = matches ? 0 : 1
  },
  (error: unknown) => {
    process.stderr.write(`differential: ${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  },
)
