import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { FakeBackend } from '../backends/fake-backend.ts'
import { readJournal } from '../journal/run-directory.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { budgetFlag, budgetLimit } from './__cases__/budget.cases.ts'
import { executeRun } from './execute-run.ts'
import { runWorkflow } from './run-workflow.ts'

const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))
const META = "export const meta = { name: 'budget', description: 'workflow de prueba' }\n"

const tokensByPrompt = (tokens: Record<string, number>) =>
  new FakeBackend((request) => request.prompt, { outputTokens: (request) => tokens[request.prompt] })

const run = (body: string, backend: FakeBackend, budget: number | null) =>
  runWorkflow(parseWorkflow(META + body, '/repo/wf.mjs'), { backend, cwd: '/repo', budget })

describe('budget', () => {
  for (const c of budgetLimit.cases) {
    test(`${c.id}: total ${c.total} with ${c.spentBefore} spent leaves ${c.remaining} and next call throws is ${c.nextCallThrows}`, async () => {
      const result = (await run(
        `if (${c.spentBefore} > 0) await agent('gasto')
        const remaining = String(budget.remaining())
        let nextCallThrows = false
        try { await agent('siguiente') } catch { nextCallThrows = true }
        return { remaining, nextCallThrows }`,
        tokensByPrompt({ gasto: c.spentBefore, siguiente: 1 }),
        c.total,
      )) as { remaining: string; nextCallThrows: boolean }

      assert.equal(result.remaining, String(c.remaining))
      assert.equal(result.nextCallThrows, c.nextCallThrows)
    })
  }

  test('adds the output tokens of two agents launched in parallel', async () => {
    const spent = await run(
      "await parallel([() => agent('a'), () => agent('b')])\nreturn budget.spent()",
      tokensByPrompt({ a: 300, b: 450 }),
      null,
    )

    assert.equal(spent, 750)
  })

  test('exposes the launch cap as budget.total', async () => {
    assert.equal(await run('return budget.total', tokensByPrompt({}), 1000), 1000)
  })

  test('records budget.total in run-start', async () => {
    const stateDir = makeTempDir()

    await executeRun(parseWorkflow(`${META}return 1`, '/repo/wf.mjs'), {
      backend: tokensByPrompt({}),
      cwd: makeTempDir(),
      stateDir,
      budget: 20000,
    })

    const [runId] = readdirSync(join(stateDir, 'runs'))
    const [runStart] = readJournal(join(stateDir, 'runs', runId, 'journal.jsonl'))
    assert.equal(runStart.type, 'run-start')
    assert.equal(runStart.budget, 20000)
  })
})

describe('perigee run --budget', () => {
  for (const c of budgetFlag.cases) {
    test(`${c.id}: --budget ${c.flagValue} sets budget.total to ${c.total}`, () => {
      const cwd = makeTempDir()
      writeFileSync(join(cwd, 'wf.mjs'), `${META}return budget.total`)
      const flag = c.flagValue === null ? [] : ['--budget', String(c.flagValue)]

      const child = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground', ...flag], {
        cwd,
        env: { ...fakeClaude().env, PERIGEE_HOME: makeTempDir() },
        encoding: 'utf8',
      })

      assert.equal(child.stderr, '')
      assert.equal(child.stdout, `${c.total}\n`)
    })
  }

  test('rejects a budget that is not a number of tokens', () => {
    const cwd = makeTempDir()
    writeFileSync(join(cwd, 'wf.mjs'), `${META}return 1`)

    const child = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground', '--budget', '5m'], {
      cwd,
      env: { ...fakeClaude().env, PERIGEE_HOME: makeTempDir() },
      encoding: 'utf8',
    })

    assert.equal(child.status, 1)
    assert.match(child.stderr, /--budget expects a number of output tokens/)
  })
})
