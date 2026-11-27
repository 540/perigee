import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { type AgentResult, type Backend, BackendError } from '../backends/backend.ts'
import { FakeBackend } from '../backends/fake-backend.ts'
import { parseWorkflow } from '../loader/load-workflow.ts'
import { executeRun } from '../runtime/execute-run.ts'
import { fakeClaude, makeTempDir } from '../testing/fake-claude.ts'
import { git, withoutGit } from '../testing/git.ts'
import { journalEvents, runDirFiles } from './__cases__/journal.cases.ts'
import { type JournalEvent, makeRunId, readJournal } from './run-directory.ts'

const MAIN = fileURLToPath(new URL('../cli/main.ts', import.meta.url))
const FIXTURE = fileURLToPath(new URL('../../test/fixtures/claude-cli/text-success.jsonl', import.meta.url))
const SCRIPT =
  "export const meta = { name: 'journal', description: 'workflow de prueba' }\n" +
  "phase('A'); log('hola'); await agent('x', { label: 'uno' }); phase('B'); return 7\n"

const onlyRunDir = (stateDir: string) => {
  const [runId] = readdirSync(join(stateDir, 'runs'))
  return join(stateDir, 'runs', runId)
}

const runInState = async (script: string, backend: Backend) => {
  const stateDir = makeTempDir()
  await executeRun(parseWorkflow(script, '/repo/wf.mjs'), { backend, cwd: makeTempDir(), stateDir })
  return readJournal(join(onlyRunDir(stateDir), 'journal.jsonl'))
}

const stubBackend = (run: () => Promise<AgentResult>): Backend => ({ name: 'stub', maxConcurrency: 6, run })

const perigeoRunInRepo = () => {
  const repo = makeTempDir()
  git(repo, 'init', '-q')
  writeFileSync(join(repo, 'wf.mjs'), SCRIPT)
  git(repo, 'add', '.')
  git(repo, 'commit', '-q', '-m', 'init')
  const stateDir = makeTempDir()
  const child = spawnSync(process.execPath, [MAIN, 'run', './wf.mjs', '--foreground'], {
    cwd: repo,
    env: withoutGit(fakeClaude({ PERIGEO_HOME: stateDir }).env),
    encoding: 'utf8',
  })
  assert.equal(child.status, 0, child.stderr)
  return { repo, runDir: onlyRunDir(stateDir) }
}

const mainValue = (event: JournalEvent) =>
  ({
    'run-start': null,
    phase: event.title,
    log: event.message,
    'agent-start': event.label,
    'agent-end': event.label,
    'run-end': event.result,
  })[event.type]

describe('run directory', () => {
  const { repo, runDir } = perigeoRunInRepo()
  const agentId = readJournal(join(runDir, 'journal.jsonl')).find((event) => event.type === 'agent-start')?.agentId
  const pathOf = (file: string) => join(runDir, file.replace('<agentId>', String(agentId)))
  const fields = runDirFiles.cases[0].requiredContent
  const checks: Record<(typeof runDirFiles.cases)[number]['requiredContent'], (content: string) => void> = {
    [fields]: (content) => {
      const metadata = JSON.parse(content)
      for (const key of fields.split(', ')) assert.ok(key in metadata, `lacks ${key}`)
      assert.equal(metadata.workflow, 'journal')
      assert.equal(metadata.scriptPath, join(repo, 'wf.mjs'))
      assert.equal(metadata.repo, repo)
      assert.equal(metadata.gitSha, git(repo, 'rev-parse', 'HEAD').trim())
      assert.equal(metadata.status, 'completed')
      assert.equal(typeof metadata.pid, 'number')
      assert.ok(Date.parse(metadata.endedAt) >= Date.parse(metadata.startedAt))
    },
    'byte-identical copy of the executed script': (content) => {
      assert.equal(content, readFileSync(join(repo, 'wf.mjs'), 'utf8'))
    },
    'one JSON object per line': (content) => {
      const lines = content.split('\n')
      assert.equal(lines.pop(), '')
      assert.deepEqual(
        lines.map((line) => JSON.parse(line).seq),
        lines.map((_, index) => index + 1),
      )
    },
    'full stream-json output of that agent': (content) => {
      assert.equal(content, readFileSync(FIXTURE, 'utf8'))
    },
    'value returned by the workflow': (content) => {
      assert.equal(JSON.parse(content), 7)
    },
  }

  for (const c of runDirFiles.cases) {
    test(`${c.id}: ${c.file} holds ${c.requiredContent}`, () => {
      checks[c.requiredContent](readFileSync(pathOf(c.file), 'utf8'))
    })
  }

  test('leaves no new files in the target repo', () => {
    assert.equal(git(repo, 'status', '--porcelain'), '')
  })
})

describe('journal events', async () => {
  const events = await runInState(SCRIPT, new FakeBackend(() => 'ok'))

  for (const c of journalEvents.cases) {
    test(`${c.id}: event ${c.seq} is ${c.type} with ${c.value}`, () => {
      const event = events[c.seq - 1]
      assert.equal(event.seq, c.seq)
      assert.equal(event.type, c.type)
      assert.equal(mainValue(event), c.value)
    })
  }

  test('writes exactly the events of the workflow', () => {
    assert.equal(events.length, journalEvents.cases.length)
  })
})

const USAGE = {
  inputTokens: 11,
  outputTokens: 22,
  cacheReadTokens: 33,
  cacheWriteTokens: 44,
  costUsd: 0.5,
  turns: 3,
  toolCalls: { Bash: 2 },
  permissionDenials: { Write: 1 },
  models: { m: { inputTokens: 11, outputTokens: 22, cacheReadTokens: 33, cacheWriteTokens: 44, costUsd: 0.5 } },
}

describe('command-start and command-end', () => {
  test('record the commands that an agent waits for, with its agentId, between its agent-start and agent-end', async () => {
    const backend: Backend = {
      name: 'stub',
      maxConcurrency: 6,
      run: async (request) => {
        request.onCommand?.('start', 'b1')
        request.onCommand?.('end', 'b1')
        return { output: 'listo', usage: USAGE }
      },
    }

    const events = await runInState(SCRIPT, backend)

    assert.deepEqual(
      events
        .filter((event) => event.type.startsWith('agent-') || event.type.startsWith('command-'))
        .map(({ type, agentId, commandId }) => ({ type, agentId, ...(commandId === undefined ? {} : { commandId }) })),
      [
        { type: 'agent-start', agentId: 'agent-1' },
        { type: 'command-start', agentId: 'agent-1', commandId: 'b1' },
        { type: 'command-end', agentId: 'agent-1', commandId: 'b1' },
        { type: 'agent-end', agentId: 'agent-1' },
      ],
    )
  })
})

describe('agent-end', () => {
  test('carries label, cache key, output, the whole usage and duration', async () => {
    const backend = stubBackend(async () => ({ output: 'listo', usage: USAGE }))

    const events = await runInState(SCRIPT, backend)

    const end = events.find((event) => event.type === 'agent-end')
    assert.equal(end?.label, 'uno')
    assert.match(String(end?.cacheKey), /^[0-9a-f]{64}:1$/)
    assert.equal(end?.output, 'listo')
    const {
      inputTokens,
      outputTokens,
      cacheReadTokens,
      cacheWriteTokens,
      costUsd,
      turns,
      toolCalls,
      permissionDenials,
      models,
    } = end ?? {}
    assert.deepEqual(
      {
        inputTokens,
        outputTokens,
        cacheReadTokens,
        cacheWriteTokens,
        costUsd,
        turns,
        toolCalls,
        permissionDenials,
        models,
      },
      USAGE,
    )
    assert.equal(typeof end?.durationMs, 'number')
  })

  test('carries the reason when agent() returns null', async () => {
    const backend = stubBackend(async () => {
      throw new BackendError('error', 'boom')
    })

    const events = await runInState(SCRIPT, backend)

    const end = events.find((event) => event.type === 'agent-end')
    assert.equal(end?.output, null)
    assert.equal(end?.reason, 'error')
  })

  test('carries the denials of a failed agent without giving it a usage', async () => {
    const backend = stubBackend(async () => {
      throw new BackendError('error', 'max turns', { permissionDenials: { Bash: 3 } })
    })

    const events = await runInState(SCRIPT, backend)

    const end = events.find((event) => event.type === 'agent-end')
    assert.equal(end?.output, null)
    assert.deepEqual(end?.permissionDenials, { Bash: 3 })
    assert.ok(!('inputTokens' in (end ?? {})))
  })

  test('carries the permission mode claude started in, for a finished agent and for a failed one', async () => {
    const finished = await runInState(
      SCRIPT,
      stubBackend(async () => ({ output: 'listo', usage: USAGE, effectivePermissionMode: 'acceptEdits' })),
    )
    const failed = await runInState(
      SCRIPT,
      stubBackend(async () => {
        throw new BackendError('error', 'wrong mode', { effectivePermissionMode: 'default' })
      }),
    )

    assert.equal(finished.find((event) => event.type === 'agent-end')?.effectivePermissionMode, 'acceptEdits')
    assert.equal(failed.find((event) => event.type === 'agent-end')?.effectivePermissionMode, 'default')
  })

  test('leaves the denials out of a failed agent whose backend reported none', async () => {
    const backend = stubBackend(async () => {
      throw new BackendError('error', 'boom')
    })

    const events = await runInState(SCRIPT, backend)

    assert.ok(!('permissionDenials' in (events.find((event) => event.type === 'agent-end') ?? {})))
  })

  test('carries the phase option of agent() although the backend never receives it', async () => {
    const script =
      "export const meta = { name: 'ph', description: 'fase' }\nawait agent('x', { label: 'uno', phase: 'Analyze' })\n"
    const backend = new FakeBackend(() => 'ok')

    const events = await runInState(script, backend)

    const end = events.find((event) => event.type === 'agent-end')
    assert.equal(end?.phase, 'Analyze')
    assert.ok(!('phase' in backend.requests[0]))
  })

  test('numbers repeated calls with the same cache hash', async () => {
    const script =
      "export const meta = { name: 'rep', description: 'repeticiones' }\nawait agent('x'); await agent('x')\n"

    const events = await runInState(script, new FakeBackend(() => 'ok'))

    const [first, second] = events.filter((event) => event.type === 'agent-end').map((event) => String(event.cacheKey))
    assert.equal(first.replace(/:1$/, ':2'), second)
  })
})

describe('phase', () => {
  test('journals a title missing from meta.phases as its own group', async () => {
    const script =
      "export const meta = { name: 'fases', description: 'fases', phases: [{ title: 'A' }] }\nphase('A'); phase('Z')\n"

    const events = await runInState(script, new FakeBackend(() => 'ok'))

    assert.deepEqual(
      events.filter((event) => event.type === 'phase').map((event) => event.title),
      ['A', 'Z'],
    )
  })
})

describe('runId', () => {
  test('is <workflow>-<date>-<time>-<hex suffix> in local time', () => {
    const runId = makeRunId('implement', new Date(2026, 9, 25, 11, 32))

    assert.match(runId, /^implement-\d{8}-\d{4}-[0-9a-f]{4}$/)
    assert.ok(runId.startsWith('implement-20261025-1132-'))
  })
})

describe('readJournal', () => {
  test('drops a truncated last line left by kill -9', () => {
    const path = join(makeTempDir(), 'journal.jsonl')
    writeFileSync(path, '{"seq":1,"type":"run-start"}\n{"seq":2,"type":"phase","title":"A"}\n{"seq":3,"ty')

    assert.deepEqual(
      readJournal(path).map((event) => event.seq),
      [1, 2],
    )
  })
})
