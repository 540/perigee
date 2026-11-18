---
predictable: spec
---
## Specification Details
- **ID:** SPEC-019
- **Name:** src/backends/backend.ts

### Description
<!-- predictable:module-summary=Defines the abstract Backend interface and request/usage types that the runtime uses to dispatch agent runs to a specific coding agent CLI implementation. -->
**Areas:** Backends

`backend.ts` — Backend. No requirements recorded yet.

### Declarations

`BackendError` — Declares 1 operation: `constructor`(`reason`, `message`).

`Backend` — Declares 1 operation: `run`(`request`).

`backend` — Declares 3 functions: `addCost`(`a`, `b`) (internal), `addTokens`(`a`, `b`) and `countToolCalls`(`names`).

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it.
