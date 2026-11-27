import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { runOutput } from './__cases__/run-output.cases.ts'

const MAIN = fileURLToPath(new URL('./main.ts', import.meta.url))
const META = "export const meta = { name: 'wf', description: 'workflow de prueba' }\n"

const SCRIPTS: Record<(typeof runOutput.cases)[number]['scriptOutcome'], string> = {
  'returns-string-pong': "return await agent('Responde exactamente: pong')",
  'returns-object-a1': 'return { a: 1 }',
  'returns-undefined': 'const unused = 1',
  'throws-error-boom': "throw new Error('boom')",
}

const perigeoRun = (body: string, extraArgs: string[] = []) => {
  const cwd = makeTempDir()
  writeFileSync(join(cwd, 'wf.mjs'), META + body)
  const fake = fakeClaude()
  const child = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground', ...extraArgs], {
    cwd,
    env: { ...fake.env, PERIGEO_HOME: makeTempDir() },
    encoding: 'utf8',
  })
  return { ...child, cwd, calls: fake.calls }
}

describe('perigeo run --foreground', () => {
  for (const c of runOutput.cases) {
    test(`${c.id}: ${c.scriptOutcome} prints ${c.stdout} and exits ${c.exitCode}`, () => {
      const child = perigeoRun(SCRIPTS[c.scriptOutcome])

      assert.equal(child.stdout, c.stdout === null ? '' : `${c.stdout}\n`)
      if (c.stderrContains === null) assert.equal(child.stderr, '')
      else assert.match(child.stderr, new RegExp(c.stderrContains))
      assert.equal(child.status, c.exitCode)
    })
  }

  const perigeoStart = (args: string[], workflow?: string) => {
    const cwd = makeTempDir()
    if (workflow !== undefined) writeFileSync(join(cwd, 'wf.mjs'), workflow)
    return spawnSync(process.execPath, [MAIN, 'run', ...args], {
      cwd,
      env: { ...fakeClaude().env, PERIGEO_HOME: makeTempDir() },
      encoding: 'utf8',
    })
  }

  for (const [situation, args, workflow, reason] of [
    ['a workflow that does not exist', ['./missing.mjs'], undefined, 'workflow-not-found'],
    ['a workflow with no meta', ['./wf.mjs'], 'return 1', 'invalid-workflow'],
    ['a budget that is not a number', ['./wf.mjs', '--budget', 'lots'], META, 'invalid-config'],
  ] as const) {
    test(`${situation} fails before the run starts and names its reason ${reason} after the error`, () => {
      const child = perigeoStart([...args], workflow)

      assert.match(child.stderr, new RegExp(`^perigeo: [A-Za-z]*Error: .*\\nperigeo: failure: ${reason}\\n$`))
      assert.equal(child.status, 1)
    })
  }

  test('delivers --args as a JSON object', () => {
    const child = perigeoRun('return args.n * 2', ['--args', '{"n":3}'])

    assert.equal(child.stdout, '6\n')
    assert.equal(child.status, 0)
  })

  test('hides process from the script', () => {
    assert.equal(perigeoRun('return typeof process').stdout, 'undefined\n')
  })

  test('launches claude in the current directory with the prompt on stdin', () => {
    const child = perigeoRun("return await agent('Responde exactamente: pong')")

    const [call] = child.calls()
    assert.equal(call.cwd, child.cwd)
    assert.equal(call.stdin, 'Responde exactamente: pong')
  })
})
