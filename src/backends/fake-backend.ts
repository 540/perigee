import { type AgentRequest, type AgentResult, type Backend, NO_TOKENS } from './backend.ts'

export type FakeResponder = (request: AgentRequest) => unknown

export type FakeBackendOptions = {
  name?: string
  maxConcurrency?: number
  outputTokens?: (request: AgentRequest) => number
}

export class FakeBackend implements Backend {
  readonly name: string
  readonly maxConcurrency: number
  readonly requests: AgentRequest[] = []
  readonly #respond: FakeResponder
  readonly #outputTokens: (request: AgentRequest) => number
  #inFlight = 0
  #maxInFlight = 0

  constructor(
    respond: FakeResponder,
    { name = 'fake', maxConcurrency = 6, outputTokens = () => 0 }: FakeBackendOptions = {},
  ) {
    this.name = name
    this.#respond = respond
    this.#outputTokens = outputTokens
    this.maxConcurrency = maxConcurrency
  }

  get maxInFlight() {
    return this.#maxInFlight
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    this.requests.push(request)
    this.#inFlight++
    this.#maxInFlight = Math.max(this.#maxInFlight, this.#inFlight)
    try {
      return {
        output: await this.#respond(request),
        usage: {
          ...NO_TOKENS,
          outputTokens: this.#outputTokens(request),
          costUsd: null,
          turns: null,
          toolCalls: {},
          models: {},
        },
      }
    } finally {
      this.#inFlight--
    }
  }
}
