export const backendConcurrency = {
  fixtures: {},
  inputs: ['fileValue', 'flagValue'],
  equivalents: [],
  cases: [
    {
      id: 101,
      fileValue: null,
      flagValue: null,
      effective: 6,
    },
    {
      id: 102,
      fileValue: 3,
      flagValue: null,
      effective: 3,
    },
    {
      id: 103,
      fileValue: 3,
      flagValue: 4,
      effective: 4,
    },
    {
      id: 104,
      fileValue: null,
      flagValue: 2,
      effective: 2,
    },
  ],
} as const

export type BackendConcurrencyCase = (typeof backendConcurrency.cases)[number]

export const agentTimeout = {
  fixtures: {},
  inputs: ['fileValue', 'flagValue'],
  equivalents: [],
  cases: [
    {
      id: 201,
      fileValue: null,
      flagValue: null,
      effective: 60,
    },
    {
      id: 202,
      fileValue: 30,
      flagValue: null,
      effective: 30,
    },
    {
      id: 203,
      fileValue: 30,
      flagValue: 45,
      effective: 45,
    },
    {
      id: 204,
      fileValue: null,
      flagValue: 90,
      effective: 90,
    },
  ],
} as const

export type AgentTimeoutCase = (typeof agentTimeout.cases)[number]

export const permissionMode = {
  fixtures: {},
  inputs: ['fileValue', 'skipPermissionsFlag'],
  equivalents: [],
  cases: [
    {
      id: 301,
      fileValue: null,
      skipPermissionsFlag: false,
      effective: 'acceptEdits',
    },
    {
      id: 302,
      fileValue: null,
      skipPermissionsFlag: true,
      effective: 'bypassPermissions',
    },
    {
      id: 303,
      fileValue: 'acceptEdits',
      skipPermissionsFlag: true,
      effective: 'bypassPermissions',
    },
  ],
} as const

export type PermissionModeCase = (typeof permissionMode.cases)[number]

export const configErrors = {
  fixtures: {},
  inputs: ['fileContent'],
  equivalents: [],
  cases: [
    {
      id: 401,
      fileContent: 'missing-file',
      exitCode: 0,
      errorContains: null,
    },
    {
      id: 402,
      fileContent: '{"foo":1}',
      exitCode: 1,
      errorContains: 'foo',
    },
    {
      id: 403,
      fileContent: '{"backends":{"claude-cli":{"concurrency":"seis"}}}',
      exitCode: 1,
      errorContains: 'concurrency',
    },
    {
      id: 404,
      fileContent: '{"backends":{"claude-cli":{"auth":"token"}}}',
      exitCode: 1,
      errorContains: 'auth',
    },
    {
      id: 405,
      fileContent: '{"backends":{"claude-cli":{"permissionMode":"bypassPermissions"}}}',
      exitCode: 1,
      errorContains: 'permissionMode',
    },
  ],
} as const

export type ConfigErrorsCase = (typeof configErrors.cases)[number]
