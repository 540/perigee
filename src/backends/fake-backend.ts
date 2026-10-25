import type { AgentRequest, AgentResult, Backend } from './backend.ts'

export type FakeResponder = (request: AgentRequest) => unknown

export class FakeBackend implements Backend {
  readonly name = 'fake'
  readonly requests: AgentRequest[] = []
  readonly #respond: FakeResponder

  constructor(respond: FakeResponder) {
    this.#respond = respond
  }

  async run(request: AgentRequest): Promise<AgentResult> {
    this.requests.push(request)
    return {
      output: this.#respond(request),
      usage: { inputTokens: 0, outputTokens: 0 },
      model: request.model ?? 'fake',
    }
  }
}
