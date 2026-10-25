import type { AgentRequest, AgentResult, Backend } from './backend.ts'

export type FakeResponder = (request: AgentRequest) => unknown

export class FakeBackend implements Backend {
  readonly name = 'fake'
  readonly maxConcurrency: number
  readonly requests: AgentRequest[] = []
  readonly #respond: FakeResponder
  #inFlight = 0
  #maxInFlight = 0

  constructor(respond: FakeResponder, { maxConcurrency = 6 }: { maxConcurrency?: number } = {}) {
    this.#respond = respond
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
        usage: { inputTokens: 0, outputTokens: 0 },
        model: request.model ?? 'fake',
      }
    } finally {
      this.#inFlight--
    }
  }
}
