export const runStates = {
  fixtures: {},
  inputs: ['pidAlive', 'journalClosed', 'closeReason'],
  equivalents: [],
  cases: [
    {
      id: 101,
      pidAlive: true,
      journalClosed: false,
      closeReason: null,
      state: 'running',
    },
    {
      id: 102,
      pidAlive: false,
      journalClosed: false,
      closeReason: null,
      state: 'orphaned',
    },
    {
      id: 103,
      pidAlive: false,
      journalClosed: true,
      closeReason: 'completed',
      state: 'completed',
    },
    {
      id: 104,
      pidAlive: false,
      journalClosed: true,
      closeReason: 'failed',
      state: 'failed',
    },
    {
      id: 105,
      pidAlive: false,
      journalClosed: true,
      closeReason: 'stopped',
      state: 'stopped',
    },
    {
      id: 106,
      pidAlive: true,
      journalClosed: true,
      closeReason: 'completed',
      state: 'completed',
    },
  ],
} as const

export type RunStatesCase = (typeof runStates.cases)[number]
