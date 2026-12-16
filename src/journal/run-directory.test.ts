import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { describe, test } from 'node:test'
import { makeTempDir } from '../testing/fake-claude.ts'
import { makeRunId, RunDirectory, readJournal } from './run-directory.ts'

describe('makeRunId', () => {
  test('joins the workflow name, the local date and time and four hex characters', () => {
    const id = makeRunId('review', new Date(2026, 0, 5, 7, 9))

    assert.match(id, /^review-20260105-0709-[0-9a-f]{4}$/)
  })
})

describe('RunDirectory constructor', () => {
  test('creates the run directory with its agents folder', () => {
    const path = join(makeTempDir(), 'run')

    new RunDirectory(path)

    assert.ok(existsSync(join(path, 'agents')))
  })
})

describe('RunDirectory.append', () => {
  test('writes each event as a line with a sequence number counting from one and an ISO time', () => {
    const path = join(makeTempDir(), 'run')
    const runDirectory = new RunDirectory(path)

    runDirectory.append({ type: 'run_started' })
    runDirectory.append({ type: 'run_finished' })

    const events = readJournal(join(path, 'journal.jsonl'))
    assert.deepEqual(
      events.map(({ seq, type }) => ({ seq, type })),
      [
        { seq: 1, type: 'run_started' },
        { seq: 2, type: 'run_finished' },
      ],
    )
    assert.equal(new Date(events[0].at).toISOString(), events[0].at)
  })
})

describe('readJournal', () => {
  test('leaves out a last line with no newline after it', () => {
    const path = join(makeTempDir(), 'journal.jsonl')
    writeFileSync(path, '{"seq":1,"type":"a"}\n{"seq":2,"ty')

    assert.deepEqual(readJournal(path), [{ seq: 1, type: 'a' }])
  })
})

describe('RunDirectory.reopen', () => {
  test('cuts a half-written last line and goes on numbering after the last whole event', () => {
    const path = join(makeTempDir(), 'run')
    mkdirSync(path)
    writeFileSync(join(path, 'journal.jsonl'), '{"seq":1,"type":"a"}\n{"seq":2,"type":"b"}\n{"seq":3,"ty')

    const { runDirectory, events } = RunDirectory.reopen(path)
    runDirectory.append({ type: 'c' })

    assert.deepEqual(
      events.map((event) => event.seq),
      [1, 2],
    )
    assert.deepEqual(
      readJournal(join(path, 'journal.jsonl')).map(({ seq, type }) => ({ seq, type })),
      [
        { seq: 1, type: 'a' },
        { seq: 2, type: 'b' },
        { seq: 3, type: 'c' },
      ],
    )
  })
})

describe('RunDirectory.transcriptPath', () => {
  test('is the agent id with .jsonl inside the agents folder', () => {
    const path = join(makeTempDir(), 'run')

    assert.equal(new RunDirectory(path).transcriptPath('agent-7'), join(path, 'agents', 'agent-7.jsonl'))
  })
})

describe('RunDirectory.unclassifiedPath', () => {
  test('is the label with .jsonl inside the unclassified folder while it fits a file name', () => {
    const path = join(makeTempDir(), 'run')

    assert.equal(new RunDirectory(path).unclassifiedPath('review'), join(path, 'unclassified', 'review.jsonl'))
  })

  test('gives a path that can be written for a label longer than a file name allows', () => {
    const runDirectory = new RunDirectory(join(makeTempDir(), 'run'))

    const path = runDirectory.unclassifiedPath('x'.repeat(300))

    assert.doesNotThrow(() => {
      mkdirSync(dirname(path), { recursive: true })
      writeFileSync(path, 'salida')
    })
  })

  test('gives two long labels with the same start different files of at most 255 bytes', () => {
    const runDirectory = new RunDirectory(join(makeTempDir(), 'run'))

    const first = basename(runDirectory.unclassifiedPath(`${'é'.repeat(200)}a`))
    const second = basename(runDirectory.unclassifiedPath(`${'é'.repeat(200)}b`))

    assert.notEqual(first, second)
    assert.ok(Buffer.byteLength(first) <= 255)
    assert.ok(first.startsWith('é') && first.endsWith('.jsonl'))
  })
})

describe('RunDirectory.writeJson', () => {
  test('writes the value as indented JSON with a final newline and leaves no temporary file', () => {
    const path = join(makeTempDir(), 'run')
    const runDirectory = new RunDirectory(path)

    runDirectory.writeJson('run.json', { status: 'running' })

    assert.equal(readFileSync(join(path, 'run.json'), 'utf8'), '{\n  "status": "running"\n}\n')
    assert.deepEqual(readdirSync(path).sort(), ['agents', 'run.json'])
  })
})
