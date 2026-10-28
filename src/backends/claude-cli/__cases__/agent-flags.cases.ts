export const optionFlags = {
  fixtures: {},
  inputs: ['option', 'value'],
  equivalents: [],
  cases: [
    {
      id: 101,
      option: 'schema',
      value: 'present',
      flag: '--json-schema',
    },
    {
      id: 102,
      option: 'model',
      value: 'opus',
      flag: '--model opus',
    },
    {
      id: 103,
      option: 'effort',
      value: 'low',
      flag: '--effort low',
    },
    {
      id: 104,
      option: 'agentType',
      value: 'task-implementer',
      flag: '--agent task-implementer',
    },
    {
      id: 105,
      option: 'label',
      value: 'analyze DEMO-4242',
      flag: null,
    },
    {
      id: 106,
      option: 'phase',
      value: 'Analyze',
      flag: null,
    },
  ],
} as const

export type OptionFlagsCase = (typeof optionFlags.cases)[number]

export const fixedFlags = {
  fixtures: {},
  inputs: [],
  equivalents: [],
  cases: [
    {
      id: 201,
      flag: '-p',
    },
    {
      id: 202,
      flag: '--output-format stream-json',
    },
    {
      id: 203,
      flag: '--verbose',
    },
    {
      id: 204,
      flag: '--permission-mode acceptEdits',
    },
    {
      id: 205,
      flag: '--no-session-persistence',
    },
    {
      id: 206,
      flag: '--disallowedTools Workflow ScheduleWakeup CronCreate CronDelete RemoteTrigger',
    },
    {
      id: 207,
      flag: '--settings {"outputStyle":"default"}',
    },
  ],
} as const

export type FixedFlagsCase = (typeof fixedFlags.cases)[number]

export const agentResult = {
  fixtures: {
    structuredOutput: '{"ok":true}',
    finalText: 'listo',
  },
  inputs: ['hasSchema', 'processOutcome'],
  equivalents: [],
  cases: [
    {
      id: 301,
      hasSchema: true,
      processOutcome: 'success',
      returns: '{"ok":true}',
      nullReason: null,
    },
    {
      id: 302,
      hasSchema: true,
      processOutcome: 'schema-mismatch',
      returns: null,
      nullReason: 'schema-mismatch',
    },
    {
      id: 303,
      hasSchema: true,
      processOutcome: 'process-error',
      returns: null,
      nullReason: 'error',
    },
    {
      id: 304,
      hasSchema: false,
      processOutcome: 'success',
      returns: 'listo',
      nullReason: null,
    },
    {
      id: 305,
      hasSchema: false,
      processOutcome: 'schema-mismatch',
      returns: 'not-applicable',
      nullReason: 'not-applicable',
    },
    {
      id: 306,
      hasSchema: false,
      processOutcome: 'process-error',
      returns: null,
      nullReason: 'error',
    },
  ],
} as const

export type AgentResultCase = (typeof agentResult.cases)[number]
