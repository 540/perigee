import { spawnSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

type Value = string | number | boolean | null
type Row = { id: number } & Record<string, Value>
type Table = { inputs: string[]; cases: Row[] }
type TestsOutcome = 'fail' | 'pass' | 'not-run'
type Status = 'killed' | 'survived' | 'no-test' | 'equivalent'
type Cell = { table: string; id: number; column: string; from: Value; to: Value; status: Status }
type FileReport = { file: string; tests: string[]; cells: Cell[] }

const REGISTER = join(import.meta.dirname, 'register-mutant.ts')
const EXCLUDE = ['**/node_modules']

const { values, positionals } = parseArgs({ allowPositionals: true, options: { report: { type: 'string' } } })
const cwd = process.cwd()
const casesFiles = positionals.length
  ? positionals.map((file) => relative(cwd, resolve(file)))
  : globSync('**/__cases__/*.cases.ts', { cwd, exclude: EXCLUDE }).sort()

const mutant = (value: Value, column: string, rows: Row[]): Value => {
  if (typeof value === 'boolean') return !value
  if (typeof value === 'number') return value + 1
  if (value === 'present') return null
  const other = rows.map((row) => row[column]).find((candidate) => candidate !== value)
  if (other !== undefined) return other
  return value === null ? 'present' : `${value}-mutant`
}

const STATUS_BY_OUTCOME: Record<TestsOutcome, Status> = { fail: 'killed', pass: 'survived', 'not-run': 'no-test' }

const exitCodeOf = ({ survived, noTest }: { survived: number; noTest: number }) => (survived + noTest > 0 ? 1 : 0)

const testsReading = (casesFile: string) =>
  globSync('**/*.test.ts', { cwd, exclude: EXCLUDE })
    .sort()
    .filter((test) => readFileSync(test, 'utf8').includes(basename(casesFile)))

const writeMutatedCopy = (tables: Record<string, Table>, cell: Omit<Cell, 'status'>, copy: string) =>
  writeFileSync(
    copy,
    Object.entries(tables)
      .map(([name, table]) => {
        const mutated =
          name === cell.table
            ? {
                ...table,
                cases: table.cases.map((row) => (row.id === cell.id ? { ...row, [cell.column]: cell.to } : row)),
              }
            : table
        return `export const ${name} = ${JSON.stringify(mutated)}\n`
      })
      .join(''),
  )

const runTests = (tests: string[], original: string, copy: string, id: number): TestsOutcome => {
  const child = spawnSync(
    process.execPath,
    [
      '--import',
      REGISTER,
      '--test',
      '--test-isolation=none',
      '--test-reporter=tap',
      `--test-name-pattern=\\b${id}\\b`,
      ...tests,
    ],
    {
      cwd,
      encoding: 'utf8',
      env: {
        ...process.env,
        NODE_TEST_CONTEXT: undefined,
        PERIGEE_MUTANT_ORIGINAL: resolve(original),
        PERIGEE_MUTANT_COPY: copy,
      },
    },
  )
  const count = (label: string) => Number(child.stdout.match(new RegExp(`^# ${label} (\\d+)$`, 'm'))?.[1])
  if (count('fail') > 0) return 'fail'
  return count('pass') > 0 ? 'pass' : 'not-run'
}

const report = { status: 'running', files: [] as FileReport[], survived: 0, noTest: 0 }
const flush = () => {
  if (values.report) writeFileSync(values.report, `${JSON.stringify(report, null, 2)}\n`)
}
const tmp = mkdtempSync(join(tmpdir(), 'perigee-mutate-'))
flush()

for (const casesFile of casesFiles) {
  const tables: Record<string, Table> = await import(pathToFileURL(resolve(casesFile)).href)
  const tests = testsReading(casesFile)
  const entry: FileReport = { file: casesFile, tests, cells: [] }
  const copy = join(tmp, basename(casesFile).replace(/\.ts$/, '.mjs'))
  report.files.push(entry)
  flush()

  for (const [table, { inputs, cases }] of Object.entries(tables)) {
    const columns = Object.keys(cases[0]).filter((column) => column !== 'id' && !inputs.includes(column))
    for (const row of cases) {
      for (const column of columns) {
        const cell = { table, id: row.id, column, from: row[column], to: mutant(row[column], column, cases) }
        const mutated: Record<string, Value> = { ...row, [column]: cell.to }
        const duplicatesOtherRow = cases.some(
          (other) => other !== row && Object.keys(other).every((key) => key === 'id' || other[key] === mutated[key]),
        )
        const outcome = (): TestsOutcome => {
          if (tests.length === 0) return 'not-run'
          writeMutatedCopy(tables, cell, copy)
          return runTests(tests, casesFile, copy, row.id)
        }
        const status = duplicatesOtherRow ? 'equivalent' : STATUS_BY_OUTCOME[outcome()]
        entry.cells.push({ ...cell, status })
        if (status === 'survived') report.survived++
        if (status === 'no-test') report.noTest++
        flush()
        console.log(
          `${status.padEnd(10)} ${casesFile} ${table}#${row.id}.${column} ${JSON.stringify(cell.from)} → ${JSON.stringify(cell.to)}`,
        )
      }
    }
  }
}

report.status = 'done'
flush()
rmSync(tmp, { recursive: true, force: true })
console.log(`survived: ${report.survived}, no-test: ${report.noTest}`)
process.exitCode = exitCodeOf(report)
