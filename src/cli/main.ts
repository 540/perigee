#!/usr/bin/env node
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { ClaudeCliBackend } from '../backends/claude-cli/claude-cli-backend.ts'
import { loadWorkflow } from '../loader/load-workflow.ts'
import { resolveWorkflow } from '../loader/resolve-workflow.ts'
import { executeRun, resumeRun } from '../runtime/execute-run.ts'
import { listWorkflows } from './list.ts'

const formatResult = (result: unknown) => (typeof result === 'string' ? result : JSON.stringify(result))

const printResult = (result: unknown) => {
  if (result !== undefined) process.stdout.write(`${formatResult(result)}\n`)
}

const parseBudget = (value: string) => {
  const match = /^(\d+)(k?)$/.exec(value)
  if (!match) throw new Error(`--budget expects a number of output tokens, optionally with a k suffix: ${value}`)
  return Number(match[1]) * (match[2] ? 1000 : 1)
}

const run = async (argv: string[]) => {
  const { positionals, values } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      foreground: { type: 'boolean' },
      args: { type: 'string' },
      cwd: { type: 'string' },
      script: { type: 'string' },
      budget: { type: 'string' },
    },
  })
  const [command, file] = positionals
  const repo = resolve(values.cwd ?? process.cwd())
  const stateDir = process.env.PERIGEO_HOME ?? join(homedir(), '.perigeo')
  if (command === 'list') return listWorkflows(repo)
  if (command === 'resume' && file) {
    const { result } = await resumeRun(file, {
      backend: new ClaudeCliBackend(),
      stateDir,
      scriptPath: values.script,
      warn: (message) => process.stderr.write(`perigeo: warning: ${message}\n`),
    })
    return printResult(result)
  }
  if (command !== 'run' || !file)
    throw new Error('usage: perigeo run <file> --foreground [--args JSON] [--budget TOKENS]')
  if (!values.foreground) throw new Error('perigeo run without --foreground is not supported yet')
  const workflow = await loadWorkflow(resolveWorkflow(file, repo).path)
  const { result } = await executeRun(workflow, {
    backend: new ClaudeCliBackend(),
    cwd: repo,
    args: values.args === undefined ? undefined : JSON.parse(values.args),
    budget: values.budget === undefined ? null : parseBudget(values.budget),
    stateDir,
  })
  printResult(result)
}

run(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`perigeo: ${String(error)}\n`)
  process.exitCode = 1
})
