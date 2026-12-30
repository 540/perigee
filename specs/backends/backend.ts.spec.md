---
predictable: spec
---
## Specification Details
- **ID:** SPEC-070
- **Name:** backends/backend.ts

### Description
<!-- predictable:module-summary=The Backend module defines the abstraction and error types that let the workflow runtime invoke different coding agent tools through a uniform interface. -->
**Areas:** Backends

`backend.ts` defines the contract every backend implements and the shapes they share. A `Backend` has a `name`, a `maxConcurrency` and `run(request)`, which takes an `AgentRequest` (the prompt, the working directory and optionally a label, a JSON schema for the answer, a model, an effort, an agent type, transcript paths, an abort signal and callbacks for each process group started and each command waited on) and resolves with an `AgentResult` (the output, the `AgentUsage`, and the permission mode the agent really ran in when the backend reports it). `NO_TOKENS` is a usage of zero tokens and zero cost. `addTokens(a, b)` adds the input, output, cache-read and cache-write tokens and the cost, and the cost of the sum is `null` when either cost is `null`. `countToolCalls(names)` counts how many times each tool name occurs. `BackendError(reason, message, details)` is an `Error` named `BackendError` that carries one `BackendFailureReason` (`error`, `schema-mismatch`, `timeout`, `usage-limit`, `spawn-failed`, `cancelled`) and details whose `failureReason` is the one given, else the reason mapped to its `AgentFailureReason` (`error` becomes `unclassified`, the others keep their name). `startFailureReason(error)` gives `binary-not-found` for an error with the code `ENOENT` and `spawn-failed` otherwise.

### Declarations

`BackendError` — Declares 1 operation: `constructor`(`reason`, `message`).

`Backend` — Declares 1 operation: `run`(`request`).

`backend` — Declares 4 functions: `addCost`(`a`, `b`) (internal), `addTokens`(`a`, `b`), `countToolCalls`(`names`) and `languageNote`(`language`), the sentence that asks an agent to answer in that language.

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it.
