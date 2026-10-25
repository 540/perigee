export const mutantStatus = {
  fixtures: {},
  inputs: ['rowExecuted', 'testsOutcome', 'duplicatesOtherRow'],
  equivalents: [],
  cases: [
    {
      id: 101,
      rowExecuted: true,
      testsOutcome: 'fail',
      duplicatesOtherRow: false,
      status: 'killed',
    },
    {
      id: 102,
      rowExecuted: true,
      testsOutcome: 'pass',
      duplicatesOtherRow: false,
      status: 'survived',
    },
    {
      id: 103,
      rowExecuted: false,
      testsOutcome: 'not-run',
      duplicatesOtherRow: false,
      status: 'no-test',
    },
    {
      id: 104,
      rowExecuted: false,
      testsOutcome: 'not-run',
      duplicatesOtherRow: true,
      status: 'equivalent',
    },
  ],
} as const

export type MutantStatusCase = (typeof mutantStatus.cases)[number]

export const mutateExitCode = {
  fixtures: {},
  inputs: ['survived', 'noTest'],
  equivalents: [],
  cases: [
    {
      id: 201,
      survived: 0,
      noTest: 0,
      exitCode: 0,
    },
    {
      id: 202,
      survived: 1,
      noTest: 0,
      exitCode: 1,
    },
    {
      id: 203,
      survived: 0,
      noTest: 1,
      exitCode: 1,
    },
    {
      id: 204,
      survived: 2,
      noTest: 3,
      exitCode: 1,
    },
  ],
} as const

export type MutateExitCodeCase = (typeof mutateExitCode.cases)[number]
