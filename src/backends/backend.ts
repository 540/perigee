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
}

export type AgentUsage = {
  inputTokens: number
  outputTokens: number
  costUsd?: number
}

export type AgentResult = {
  output: unknown
  usage: AgentUsage
  model: string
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
