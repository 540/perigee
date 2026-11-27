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
  // Called when the agent starts and ends a command it waits for in the foreground, by the backends that see them.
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

// What a backend learnt about a failed agent run before it failed, for its agent-end.
export type FailureDetails = {
  permissionDenials?: Record<string, number>
  effectivePermissionMode?: string
}

export class BackendError extends Error {
  readonly reason: BackendFailureReason
  readonly details: FailureDetails

  constructor(reason: BackendFailureReason, message: string, details: FailureDetails = {}) {
    super(message)
    this.name = 'BackendError'
    this.reason = reason
    this.details = details
  }
}

export interface Backend {
  readonly name: string
  readonly maxConcurrency: number
  run(request: AgentRequest): Promise<AgentResult>
}
