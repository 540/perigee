import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Ajv, type ErrorObject } from 'ajv'
import {
  AGY_MODES,
  ANTIGRAVITY_CLI_DEFAULTS,
  AntigravityCliBackend,
  type AntigravityCliSettings,
} from '../backends/antigravity-cli/antigravity-cli-backend.ts'
import type { Backend } from '../backends/backend.ts'
import {
  CLAUDE_CLI_DEFAULTS,
  ClaudeCliBackend,
  type ClaudeCliSettings,
  SETTING_SOURCES,
} from '../backends/claude-cli/claude-cli-backend.ts'
import { CODEX_CLI_DEFAULTS, CodexCliBackend, type CodexCliSettings } from '../backends/codex-cli/codex-cli-backend.ts'
import {
  OPENCODE_CLI_DEFAULTS,
  OpencodeCliBackend,
  type OpencodeCliSettings,
} from '../backends/opencode-cli/opencode-cli-backend.ts'
import type { Routes } from '../routes/routes.ts'
import type { BackendRoute } from '../runtime/route-agent.ts'

export type ClaudeCliConfig = ClaudeCliSettings & { model: string | null }
export type CodexCliConfig = CodexCliSettings & { model: string | null }
export type OpencodeCliConfig = OpencodeCliSettings & { model: string | null }
export type AntigravityCliConfig = AntigravityCliSettings & { model: string | null }

export const BACKEND_NAMES = ['claude-cli', 'codex-cli', 'opencode-cli', 'antigravity-cli'] as const

export type BackendName = (typeof BACKEND_NAMES)[number]

export type Config = {
  backends: {
    'claude-cli': ClaudeCliConfig
    'codex-cli': CodexCliConfig
    'opencode-cli': OpencodeCliConfig
    'antigravity-cli': AntigravityCliConfig
  }
  maxConcurrency: number
  maxAgents: number
  agentTimeoutMinutes: number
}

export type ConfigFlags = {
  concurrency?: number
  agentTimeoutMinutes?: number
  model?: string
  skipPermissions?: boolean
  permissionMode?: string
  disallowedTools?: string[]
  settingSources?: string[]
  language?: string
}

export const PERMISSION_MODES = ['acceptEdits', 'auto', 'manual', 'dontAsk', 'plan']

const DEFAULTS: Config = {
  backends: {
    'claude-cli': { ...CLAUDE_CLI_DEFAULTS, model: null },
    'codex-cli': { ...CODEX_CLI_DEFAULTS, model: null },
    'opencode-cli': { ...OPENCODE_CLI_DEFAULTS, model: null },
    'antigravity-cli': { ...ANTIGRAVITY_CLI_DEFAULTS, model: null },
  },
  maxConcurrency: 16,
  maxAgents: 1000,
  agentTimeoutMinutes: 60,
}

const count = { type: 'integer', minimum: 1 }

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    backends: {
      type: 'object',
      additionalProperties: false,
      properties: {
        'claude-cli': {
          type: 'object',
          additionalProperties: false,
          properties: {
            binary: { type: 'string', minLength: 1 },
            auth: { enum: ['subscription', 'api-key'] },
            concurrency: count,
            permissionMode: { enum: PERMISSION_MODES },
            disallowedTools: { type: 'array', items: { type: 'string' } },
            settingSources: { type: 'array', items: { enum: SETTING_SOURCES }, minItems: 1, uniqueItems: true },
            language: { type: 'string', minLength: 1 },
            model: { type: 'string', minLength: 1 },
          },
        },
        'codex-cli': {
          type: 'object',
          additionalProperties: false,
          properties: {
            binary: { type: 'string', minLength: 1 },
            concurrency: count,
            sandbox: { enum: ['read-only', 'workspace-write', 'danger-full-access'] },
            formatTimeoutSeconds: { type: 'number', exclusiveMinimum: 0 },
            language: { type: 'string', minLength: 1 },
            model: { type: 'string', minLength: 1 },
          },
        },
        'opencode-cli': {
          type: 'object',
          additionalProperties: false,
          properties: {
            binary: { type: 'string', minLength: 1 },
            concurrency: count,
            autoApprove: { type: 'boolean' },
            variants: { type: 'object', additionalProperties: { type: 'string', minLength: 1 } },
            language: { type: 'string', minLength: 1 },
            model: { type: 'string', minLength: 1 },
          },
        },
        'antigravity-cli': {
          type: 'object',
          additionalProperties: false,
          properties: {
            binary: { type: 'string', minLength: 1 },
            concurrency: count,
            mode: { enum: AGY_MODES },
            skipPermissions: { type: 'boolean' },
            language: { type: 'string', minLength: 1 },
            model: { type: 'string', minLength: 1 },
          },
        },
      },
    },
    maxConcurrency: count,
    maxAgents: count,
    agentTimeoutMinutes: { type: 'number', exclusiveMinimum: 0 },
  },
}

const validate = new Ajv({ allErrors: true }).compile<Partial<Config>>(SCHEMA)

const describeError = (error: ErrorObject) => {
  if (error.keyword === 'additionalProperties')
    return `unknown key ${error.instancePath}/${error.params.additionalProperty}`
  if (error.keyword === 'enum') return `${error.instancePath} must be one of ${error.params.allowedValues.join(', ')}`
  return `${error.instancePath} ${error.message}`
}

export const loadConfig = (stateDir: string, flags: ConfigFlags): Config => {
  const path = join(stateDir, 'config.json')
  const file: unknown = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {}
  if (!validate(file)) throw new Error(`invalid config ${path}: ${validate.errors?.map(describeError).join('; ')}`)
  const claude = { ...DEFAULTS.backends['claude-cli'], ...file.backends?.['claude-cli'] }
  const codex = { ...DEFAULTS.backends['codex-cli'], ...file.backends?.['codex-cli'] }
  const opencode = { ...DEFAULTS.backends['opencode-cli'], ...file.backends?.['opencode-cli'] }
  const antigravity = { ...DEFAULTS.backends['antigravity-cli'], ...file.backends?.['antigravity-cli'] }
  if (claude.auth === 'api-key' && !process.env.ANTHROPIC_API_KEY)
    throw new Error(
      `invalid config ${path}: /backends/claude-cli/auth api-key requires ANTHROPIC_API_KEY in the environment`,
    )
  return {
    ...DEFAULTS,
    ...file,
    backends: {
      'claude-cli': {
        ...claude,
        concurrency: flags.concurrency ?? claude.concurrency,
        permissionMode: flags.skipPermissions ? 'bypassPermissions' : (flags.permissionMode ?? claude.permissionMode),
        disallowedTools: [
          ...new Set([
            ...CLAUDE_CLI_DEFAULTS.disallowedTools,
            ...claude.disallowedTools,
            ...(flags.disallowedTools ?? []),
          ]),
        ],
        settingSources: flags.settingSources ?? claude.settingSources,
        language: flags.language ?? claude.language,
        model: flags.model ?? claude.model,
      },
      'codex-cli': {
        ...codex,
        concurrency: flags.concurrency ?? codex.concurrency,
        sandbox: flags.skipPermissions ? 'danger-full-access' : codex.sandbox,
        language: flags.language ?? codex.language,
        model: flags.model ?? codex.model,
      },
      'opencode-cli': {
        ...opencode,
        concurrency: flags.concurrency ?? opencode.concurrency,
        autoApprove: flags.skipPermissions ? true : opencode.autoApprove,
        language: flags.language ?? opencode.language,
        model: flags.model ?? opencode.model,
      },
      'antigravity-cli': {
        ...antigravity,
        concurrency: flags.concurrency ?? antigravity.concurrency,
        skipPermissions: flags.skipPermissions ? true : antigravity.skipPermissions,
        language: flags.language ?? antigravity.language,
        model: flags.model ?? antigravity.model,
      },
    },
    agentTimeoutMinutes: flags.agentTimeoutMinutes ?? file.agentTimeoutMinutes ?? DEFAULTS.agentTimeoutMinutes,
  }
}

const backendsFor = (config: Config): Record<BackendName, BackendRoute> => {
  const route = (name: BackendName, backend: Backend) => ({
    backend,
    defaultModel: config.backends[name].model ?? undefined,
  })
  return {
    'claude-cli': route('claude-cli', new ClaudeCliBackend(config.backends['claude-cli'])),
    'codex-cli': route('codex-cli', new CodexCliBackend(config.backends['codex-cli'])),
    'opencode-cli': route('opencode-cli', new OpencodeCliBackend(config.backends['opencode-cli'])),
    'antigravity-cli': route('antigravity-cli', new AntigravityCliBackend(config.backends['antigravity-cli'])),
  }
}

export const configuredRunOptions = (config: Config, routes: Routes | undefined) => {
  const backends = backendsFor(config)
  return {
    ...backends['claude-cli'],
    backends,
    routes,
    maxConcurrency: config.maxConcurrency,
    maxAgents: config.maxAgents,
    agentTimeoutMs: config.agentTimeoutMinutes * 60_000,
    effectiveConfig: { ...config, routes: routes?.path ?? null },
  }
}
