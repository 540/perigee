export const resumeCache = {
  fixtures: {},
  inputs: ['previousOutcome', 'promptChanged', 'modelChanged'],
  equivalents: [],
  cases: [
    {
      id: 101,
      previousOutcome: 'success',
      promptChanged: false,
      modelChanged: false,
      cached: true,
    },
    {
      id: 102,
      previousOutcome: 'success',
      promptChanged: true,
      modelChanged: false,
      cached: false,
    },
    {
      id: 103,
      previousOutcome: 'success',
      promptChanged: false,
      modelChanged: true,
      cached: false,
    },
    {
      id: 104,
      previousOutcome: 'success',
      promptChanged: true,
      modelChanged: true,
      cached: false,
    },
    {
      id: 105,
      previousOutcome: null,
      promptChanged: false,
      modelChanged: false,
      cached: false,
    },
    {
      id: 106,
      previousOutcome: null,
      promptChanged: true,
      modelChanged: false,
      cached: false,
    },
    {
      id: 107,
      previousOutcome: null,
      promptChanged: false,
      modelChanged: true,
      cached: false,
    },
    {
      id: 108,
      previousOutcome: null,
      promptChanged: true,
      modelChanged: true,
      cached: false,
    },
  ],
} as const

export type ResumeCacheCase = (typeof resumeCache.cases)[number]
