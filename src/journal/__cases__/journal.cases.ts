export const runDirFiles = {
  fixtures: {},
  inputs: [],
  equivalents: [],
  cases: [
    {
      id: 101,
      file: 'run.json',
      requiredContent: 'workflow, scriptPath, scriptHash, args, repo, gitSha, effectiveConfig, status, pid, startedAt, endedAt',
    },
    {
      id: 102,
      file: 'script.mjs',
      requiredContent: 'byte-identical copy of the executed script',
    },
    {
      id: 103,
      file: 'journal.jsonl',
      requiredContent: 'one JSON object per line',
    },
    {
      id: 104,
      file: 'agents/<agentId>.jsonl',
      requiredContent: 'full stream-json output of that agent',
    },
    {
      id: 105,
      file: 'result.json',
      requiredContent: 'value returned by the workflow',
    },
  ],
} as const

export type RunDirFilesCase = (typeof runDirFiles.cases)[number]

export const journalEvents = {
  fixtures: {},
  inputs: [],
  equivalents: [],
  cases: [
    {
      id: 201,
      seq: 1,
      type: 'run-start',
      value: null,
    },
    {
      id: 202,
      seq: 2,
      type: 'phase',
      value: 'A',
    },
    {
      id: 203,
      seq: 3,
      type: 'log',
      value: 'hola',
    },
    {
      id: 204,
      seq: 4,
      type: 'agent-start',
      value: 'uno',
    },
    {
      id: 205,
      seq: 5,
      type: 'agent-end',
      value: 'uno',
    },
    {
      id: 206,
      seq: 6,
      type: 'phase',
      value: 'B',
    },
    {
      id: 207,
      seq: 7,
      type: 'run-end',
      value: 7,
    },
  ],
} as const

export type JournalEventsCase = (typeof journalEvents.cases)[number]
