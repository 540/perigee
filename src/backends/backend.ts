export type AgentRequest = {
  prompt: string
  model?: string
  cwd: string
  transcriptPath?: string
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

export type BackendFailureReason = 'error'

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
