---
predictable: spec
---
## Specification Details
- **ID:** SPEC-070
- **Name:** backends/backend.ts

### Description
<!-- predictable:module-summary=The Backend module defines the abstraction and error types that let the workflow runtime invoke different coding agent tools through a uniform interface. -->
**Areas:** Backends

`backend.ts` — Backend. No requirements recorded yet.

### Declarations

`BackendError` — Declares 1 operation: `constructor`(`reason`, `message`).

`Backend` — Declares 1 operation: `run`(`request`).

`backend` — Declares 4 functions: `addCost`(`a`, `b`) (internal), `addTokens`(`a`, `b`), `countToolCalls`(`names`) and `languageNote`(`language`), the sentence that asks an agent to answer in that language.

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it.
