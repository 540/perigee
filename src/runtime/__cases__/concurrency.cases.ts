export const parallelResults = {
  fixtures: {},
  inputs: ['thunk0', 'thunk1', 'thunk2'],
  equivalents: [],
  cases: [
    {
      id: 101,
      thunk0: 'ok-a',
      thunk1: 'ok-b',
      thunk2: 'ok-c',
      result: '["a","b","c"]',
      rejects: false,
    },
    {
      id: 102,
      thunk0: 'ok-a',
      thunk1: 'throws',
      thunk2: 'ok-c',
      result: '["a",null,"c"]',
      rejects: false,
    },
    {
      id: 103,
      thunk0: 'throws',
      thunk1: 'throws',
      thunk2: 'throws',
      result: '[null,null,null]',
      rejects: false,
    },
  ],
} as const

export type ParallelResultsCase = (typeof parallelResults.cases)[number]

export const pipelineItems = {
  fixtures: {},
  inputs: ['stage1', 'stage2', 'stage3'],
  equivalents: [],
  cases: [
    {
      id: 201,
      stage1: 'ok',
      stage2: 'ok',
      stage3: 'ok',
      itemResult: 'done',
      stage3Called: true,
    },
    {
      id: 202,
      stage1: 'ok',
      stage2: 'throws',
      stage3: 'ok',
      itemResult: null,
      stage3Called: false,
    },
    {
      id: 203,
      stage1: 'throws',
      stage2: 'ok',
      stage3: 'ok',
      itemResult: null,
      stage3Called: false,
    },
  ],
} as const

export type PipelineItemsCase = (typeof pipelineItems.cases)[number]

export const inFlightLimits = {
  fixtures: {},
  inputs: ['launched', 'globalLimit', 'backendLimit'],
  equivalents: [],
  cases: [
    {
      id: 301,
      launched: 20,
      globalLimit: 16,
      backendLimit: 6,
      maxInFlight: 6,
    },
    {
      id: 302,
      launched: 20,
      globalLimit: 4,
      backendLimit: 6,
      maxInFlight: 4,
    },
    {
      id: 303,
      launched: 3,
      globalLimit: 16,
      backendLimit: 6,
      maxInFlight: 3,
    },
  ],
} as const

export type InFlightLimitsCase = (typeof inFlightLimits.cases)[number]

export const hardCaps = {
  fixtures: {},
  inputs: ['primitive', 'size'],
  equivalents: [],
  cases: [
    {
      id: 401,
      primitive: 'agent-call-number',
      size: 1000,
      throws: false,
    },
    {
      id: 402,
      primitive: 'agent-call-number',
      size: 1001,
      throws: true,
    },
    {
      id: 403,
      primitive: 'parallel',
      size: 4096,
      throws: false,
    },
    {
      id: 404,
      primitive: 'parallel',
      size: 4097,
      throws: true,
    },
    {
      id: 405,
      primitive: 'pipeline',
      size: 4096,
      throws: false,
    },
    {
      id: 406,
      primitive: 'pipeline',
      size: 4097,
      throws: true,
    },
  ],
} as const

export type HardCapsCase = (typeof hardCaps.cases)[number]
