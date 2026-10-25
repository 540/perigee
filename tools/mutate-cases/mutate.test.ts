import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { makeTempDir } from '../../src/testing/fake-claude.ts'
import { mutantStatus, mutateExitCode } from './__cases__/mutation.cases.ts'

const MUTATE = fileURLToPath(new URL('./mutate.ts', import.meta.url))

const SAMPLE_TEST = `import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sample } from './__cases__/sample.cases.ts'

for (const c of sample.cases) {
  if (c.test === 'asserts') test(\`\${c.id}: out\`, () => assert.equal(c.out, c.input.toUpperCase()))
  if (c.test === 'ignores') test(\`\${c.id}: out\`, () => {})
}
`

type SampleRow = { id: number; input: string; test: 'asserts' | 'ignores' | 'none'; out: string }
type Report = {
  status: string
  survived: number
  noTest: number
  files: { file: string; cells: { table: string; id: number; column: string; status: string }[] }[]
}

const casesSource = (rows: SampleRow[]) =>
  `export const sample = ${JSON.stringify({ fixtures: { mode: 'strict' }, inputs: ['input', 'test'], equivalents: [], cases: rows })} as const\n`

const sampleProject = (rows: SampleRow[]) => {
  const cwd = makeTempDir()
  mkdirSync(join(cwd, '__cases__'))
  writeFileSync(join(cwd, '__cases__', 'sample.cases.ts'), casesSource(rows))
  writeFileSync(join(cwd, 'sample.test.ts'), SAMPLE_TEST)
  return cwd
}

const sampleRow = (id: number, test: SampleRow['test'], input = `i${id}`): SampleRow => ({
  id,
  input,
  test,
  out: input.toUpperCase(),
})

const mutate = (cwd: string, args: string[] = []) => {
  const child = spawnSync(process.execPath, [MUTATE, '--report', 'report.json', ...args], { cwd, encoding: 'utf8' })
  const report: Report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))
  return { status: child.status, report, cells: report.files.flatMap((file) => file.cells) }
}

describe('npm run mutate', () => {
  for (const c of mutantStatus.cases) {
    test(`${c.id}: rowExecuted ${c.rowExecuted}, tests ${c.testsOutcome}, duplicate ${c.duplicatesOtherRow} is ${c.status}`, () => {
      const kind = !c.rowExecuted ? 'none' : c.testsOutcome === 'fail' ? 'asserts' : 'ignores'
      const twin = { ...sampleRow(1, 'none', c.duplicatesOtherRow ? 'a' : 'b'), out: 'B' }
      const { cells } = mutate(sampleProject([sampleRow(c.id, kind, 'a'), twin]))

      assert.equal(cells.find((cell) => cell.id === c.id)?.status, c.status)
    })
  }

  for (const c of mutateExitCode.cases) {
    test(`${c.id}: survived ${c.survived} and noTest ${c.noTest} exit ${c.exitCode}`, () => {
      const rows = [
        sampleRow(1, 'asserts'),
        ...Array.from({ length: c.survived }, (_, i) => sampleRow(10 + i, 'ignores')),
        ...Array.from({ length: c.noTest }, (_, i) => sampleRow(20 + i, 'none')),
      ]
      const { status, report } = mutate(sampleProject(rows))

      assert.deepEqual([report.survived, report.noTest, status], [c.survived, c.noTest, c.exitCode])
    })
  }

  test('mutates neither input columns nor fixtures', () => {
    const { cells } = mutate(sampleProject([sampleRow(1, 'asserts'), sampleRow(2, 'ignores')]))

    assert.deepEqual(
      cells.map((cell) => cell.column),
      ['out', 'out'],
    )
  })

  test('leaves the cases file untouched', () => {
    const rows = [sampleRow(1, 'asserts'), sampleRow(2, 'none')]
    const cwd = sampleProject(rows)

    mutate(cwd)

    assert.equal(readFileSync(join(cwd, '__cases__', 'sample.cases.ts'), 'utf8'), casesSource(rows))
  })

  test('writes the report while running and marks it done at the end', async () => {
    const cwd = sampleProject([sampleRow(1, 'asserts'), sampleRow(2, 'ignores')])
    const child = spawn(process.execPath, [MUTATE, '--report', 'report.json'], { cwd })

    await once(child.stdout, 'data')
    const running: Report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))
    await once(child, 'close')
    const done: Report = JSON.parse(readFileSync(join(cwd, 'report.json'), 'utf8'))

    assert.equal(running.status, 'running')
    assert.equal(done.status, 'done')
    assert.equal(done.files[0].cells.length, 2)
  })

  test('limits the run to the given cases file', () => {
    const cwd = sampleProject([sampleRow(1, 'asserts')])
    writeFileSync(join(cwd, '__cases__', 'other.cases.ts'), casesSource([sampleRow(1, 'none')]))

    const { report } = mutate(cwd, ['__cases__/sample.cases.ts'])

    assert.deepEqual(
      report.files.map((file) => file.file),
      ['__cases__/sample.cases.ts'],
    )
  })
})
