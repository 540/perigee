export const runOutput = {
  fixtures: {},
  inputs: ['scriptOutcome'],
  equivalents: [],
  cases: [
    {
      id: 101,
      scriptOutcome: 'returns-string-pong',
      stdout: 'pong',
      stderrContains: null,
      exitCode: 0,
    },
    {
      id: 102,
      scriptOutcome: 'returns-object-a1',
      stdout: '{"a":1}',
      stderrContains: null,
      exitCode: 0,
    },
    {
      id: 103,
      scriptOutcome: 'returns-undefined',
      stdout: null,
      stderrContains: null,
      exitCode: 0,
    },
    {
      id: 104,
      scriptOutcome: 'throws-error-boom',
      stdout: null,
      stderrContains: 'boom',
      exitCode: 1,
    },
  ],
} as const

export type RunOutputCase = (typeof runOutput.cases)[number]
