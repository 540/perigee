import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const SRC = fileURLToPath(new URL('..', import.meta.url))

const caseFiles = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((path) => /(^|[/\\])__cases__[/\\][^/\\]+\.cases\.ts$/.test(path))
  .map((path) => join(SRC, path))
  .sort()

type Table = { fixtures: object; inputs: string[]; equivalents: unknown[]; cases: Record<string, unknown>[] }

describe('case tables', () => {
  test('there are case tables under src', () => {
    assert.ok(caseFiles.length > 0)
  })

  for (const file of caseFiles) {
    const name = relative(SRC, file)

    test(`${name}: every table has fixtures, inputs, empty equivalents and rows with a numeric id and every input`, async () => {
      const tables = Object.values(await import(pathToFileURL(file).href)) as Table[]
      assert.ok(tables.length > 0)
      for (const table of tables) {
        assert.equal(typeof table.fixtures, 'object')
        assert.ok(Array.isArray(table.inputs))
        assert.deepEqual(table.equivalents, [])
        assert.ok(table.cases.length > 0)
        for (const row of table.cases) {
          assert.equal(typeof row.id, 'number')
          for (const input of table.inputs) assert.ok(input in row, `row ${row.id} has no ${input}`)
        }
      }
    })

    test(`${name}: a test in the folder above imports it and puts the row id first in the test name`, () => {
      const folder = dirname(dirname(file))
      const base = file.slice(file.lastIndexOf('__cases__'))
      const tests = readdirSync(folder)
        .filter((entry) => entry.endsWith('.test.ts'))
        .map((entry) => readFileSync(join(folder, entry), 'utf8'))
        .filter((source) => source.includes(`./${base.replaceAll('\\', '/')}`))
      assert.ok(tests.length > 0)
      for (const source of tests) assert.match(source, /test\(`\$\{c\.id\}: /)
    })
  }
})
