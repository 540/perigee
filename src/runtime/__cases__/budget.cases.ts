export const budgetLimit = {
  fixtures: {},
  inputs: ['total', 'spentBefore'],
  equivalents: [],
  cases: [
    {
      id: 101,
      total: 1000,
      spentBefore: 0,
      nextCallThrows: false,
      remaining: 1000,
    },
    {
      id: 102,
      total: 1000,
      spentBefore: 999,
      nextCallThrows: false,
      remaining: 1,
    },
    {
      id: 103,
      total: 1000,
      spentBefore: 1000,
      nextCallThrows: true,
      remaining: 0,
    },
    {
      id: 104,
      total: 1000,
      spentBefore: 1200,
      nextCallThrows: true,
      remaining: 0,
    },
    {
      id: 105,
      total: null,
      spentBefore: 5000,
      nextCallThrows: false,
      remaining: 'Infinity',
    },
  ],
} as const

export type BudgetLimitCase = (typeof budgetLimit.cases)[number]

export const budgetFlag = {
  fixtures: {},
  inputs: ['flagValue'],
  equivalents: [],
  cases: [
    {
      id: 201,
      flagValue: '500k',
      total: 500000,
    },
    {
      id: 202,
      flagValue: 1200,
      total: 1200,
    },
    {
      id: 203,
      flagValue: null,
      total: null,
    },
  ],
} as const

export type BudgetFlagCase = (typeof budgetFlag.cases)[number]
