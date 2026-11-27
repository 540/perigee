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
}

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
  models: Record<string, TokenUsage>
}

export type AgentResult = {
  output: unknown
  usage: AgentUsage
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

export class BackendError extends Error {
  readonly reason: BackendFailureReason

  constructor(reason: BackendFailureReason, message: string) {
    super(message)
    this.name = 'BackendError'
    this.reason = reason
  }
}

export interface Backend {
  readonly name: string
  readonly maxConcurrency: number
  run(request: AgentRequest): Promise<AgentResult>
}
