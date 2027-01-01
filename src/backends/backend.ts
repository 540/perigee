export type AgentRequest = {
  prompt: string
  cwd: string
  label?: string
  schema?: object
  model?: string
  effort?: string
  agentType?: string
  transcriptPath?: string
  unclassifiedPath?: string
  signal?: AbortSignal
  onProcessGroup?: (pgid: number) => void
  // Called when the agent starts and stops waiting for a command, by the backends that see them.
  onCommand?: (state: CommandState, commandId: string) => void
}

export type CommandState = 'start' | 'end'

export type TokenUsage = {
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  costUsd: number | null
}

export type AgentUsage = TokenUsage & {
  turns: number | null
  toolCalls: Record<string, number>
  // Only backends that report denials set it; absent means the backend does not report them, not zero.
  // A denied tool use counts both here and in toolCalls.
  permissionDenials?: Record<string, number>
  models: Record<string, TokenUsage>
}

export type AgentResult = {
  output: unknown
  usage: AgentUsage
  // The permission mode the agent really ran in, from backends that report it.
  effectivePermissionMode?: string
}

export const NO_TOKENS: TokenUsage = {
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
}

const addCost = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b)

export const addTokens = (a: TokenUsage, b: TokenUsage): TokenUsage => ({
  inputTokens: a.inputTokens + b.inputTokens,
  outputTokens: a.outputTokens + b.outputTokens,
  cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
  cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  costUsd: addCost(a.costUsd, b.costUsd),
})

export const countToolCalls = (names: string[]) => {
  const counts: Record<string, number> = {}
  for (const name of names) counts[name] = (counts[name] ?? 0) + 1
  return counts
}

export type BackendFailureReason =
  | 'error'
  | 'schema-mismatch'
  | 'timeout'
  | 'usage-limit'
  | 'spawn-failed'
  | 'cancelled'

// Why an agent failed, finer than BackendFailureReason, which keeps its meaning: spawn-failed still fails the run.
export type AgentFailureReason =
  | 'binary-not-found'
  | 'spawn-failed'
  | 'permission-mode-mismatch'
  | 'not-authenticated'
  | 'usage-limit'
  | 'api-error'
  | 'timeout'
  | 'killed'
  | 'schema-mismatch'
  | 'command-failed'
  | 'cancelled'
  | 'unclassified'

const FAILURE_REASON_OF: Record<BackendFailureReason, AgentFailureReason> = {
  error: 'unclassified',
  'schema-mismatch': 'schema-mismatch',
  timeout: 'timeout',
  'usage-limit': 'usage-limit',
  'spawn-failed': 'spawn-failed',
  cancelled: 'cancelled',
}

// What a backend learnt about a failed agent run before it failed, for its agent-end.
export type FailureDetails = {
  permissionDenials?: Record<string, number>
  effectivePermissionMode?: string
  // Absent, it follows from the BackendFailureReason.
  failureReason?: AgentFailureReason
  // When a retry can succeed, as an ISO date: the reset of the usage limit.
  retryAt?: string
}

export class BackendError extends Error {
  readonly reason: BackendFailureReason
  readonly details: FailureDetails & { failureReason: AgentFailureReason }

  constructor(reason: BackendFailureReason, message: string, details: FailureDetails = {}) {
    super(message)
    this.name = 'BackendError'
    this.reason = reason
    this.details = { ...details, failureReason: details.failureReason ?? FAILURE_REASON_OF[reason] }
  }
}

// The reason of a binary that did not start: an ENOENT says it is not there.
export const startFailureReason = (error: Error): AgentFailureReason =>
  (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'binary-not-found' : 'spawn-failed'

export interface Backend {
  readonly name: string
  readonly maxConcurrency: number
  run(request: AgentRequest): Promise<AgentResult>
}

export const languageNote = (language: string) => `Write every answer in ${language}.`
