import { randomBytes } from 'node:crypto'
import { appendFileSync, mkdirSync, readFileSync, renameSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type JournalEventInput = { type: string } & Record<string, unknown>

export type JournalEvent = JournalEventInput & { seq: number; at: string }

const pad = (value: number) => String(value).padStart(2, '0')

export const makeRunId = (workflow: string, date: Date) => {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}`
  return `${workflow}-${day}-${time}-${randomBytes(2).toString('hex')}`
}

export const readJournal = (path: string): JournalEvent[] =>
  readFileSync(path, 'utf8')
    .split('\n')
    .slice(0, -1)
    .map((line) => JSON.parse(line))

export class RunDirectory {
  readonly path: string
  #seq = 0

  constructor(path: string, seq = 0) {
    this.path = path
    this.#seq = seq
    mkdirSync(join(path, 'agents'), { recursive: true })
  }

  static reopen(path: string) {
    const journal = join(path, 'journal.jsonl')
    const content = readFileSync(journal)
    truncateSync(journal, content.lastIndexOf('\n') + 1)
    const events = readJournal(journal)
    return { runDirectory: new RunDirectory(path, events.at(-1)?.seq), events }
  }

  append(event: JournalEventInput) {
    this.#seq += 1
    const line = JSON.stringify({ seq: this.#seq, at: new Date().toISOString(), ...event })
    appendFileSync(join(this.path, 'journal.jsonl'), `${line}\n`)
  }

  transcriptPath(agentId: string) {
    return join(this.path, 'agents', `${agentId}.jsonl`)
  }

  unclassifiedPath(label: string) {
    return join(this.path, 'unclassified', `${label}.jsonl`)
  }

  writeFile(name: string, content: string) {
    writeFileSync(join(this.path, name), content)
  }

  writeJson(name: string, value: unknown) {
    this.writeFile(`${name}.tmp`, `${JSON.stringify(value, null, 2)}\n`)
    renameSync(join(this.path, `${name}.tmp`), join(this.path, name))
  }
}
