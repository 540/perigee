import { appendFileSync, readFileSync } from 'node:fs'

const fixture = process.env.FAKE_CLAUDE_FIXTURE ?? new URL('../fixtures/claude-cli/text-success.jsonl', import.meta.url)
const stdin = readFileSync(0, 'utf8')

if (process.env.FAKE_CLAUDE_RECORD) {
  const call = { argv: process.argv.slice(2), stdin, cwd: process.cwd() }
  appendFileSync(process.env.FAKE_CLAUDE_RECORD, `${JSON.stringify(call)}\n`)
}

process.stdout.write(readFileSync(fixture))
process.exitCode = Number(process.env.FAKE_CLAUDE_EXIT_CODE ?? 0)
