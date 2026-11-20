---
predictable: spec
---
## Specification Details
- **ID:** SPEC-066
- **Name:** backends/claude-cli/claude-cli-backend.ts

### Description
<!-- predictable:module-summary=This module implements the Claude CLI backend, adapting the Claude Code command-line tool as a runtime backend for executing workflow agents and parsing its structured result and usage events. -->
**Areas:** Claude CLI Backend

`claude-cli-backend.ts` — Claude-cli-backend. REFUTED: “`ClaudeCliBackend.constructor` only works when `settings` is not null.” 4 requirements: 1 violated, 3 verified.

### Declarations

`ClaudeCliBackend` — Declares 2 operations:
- `constructor`(`settings`) — requires `settings` is not null [violated]
- `run`(`request`) — requires the `signal` of `request` is not null [verified]; `startError` is not null [verified]; `events` is not null [verified]

A `[verified]` requirement is one the operation checks itself.

`claude-cli-backend` — Declares 10 functions:
- `authEnv`(`settings`) — internal, no requirement inferred
- `buildEnv`(`settings`) — internal, no requirement inferred
- `agentDefinitionArgs`(`_pattern`) — internal, no requirement inferred
- `buildArgs`(`request`, `settings`) — internal, no requirement inferred
- `parseEvents`(`stdout`) — internal, no requirement inferred
- `isResult`(`event`) — internal, no requirement inferred
- `isUsageLimit`(`event`) — internal, no requirement inferred
- `tokensOf`(`usage`) — internal, no requirement inferred
- `toolCallsOf`(`events`) — internal, no requirement inferred
- `usageOf`(`result`, `events`) — internal, no requirement inferred

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, violated]` — the analysis found a case where the condition fails.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Analysis

#### ClaudeCliBackend.constructor <!-- predictable:group -->

##### ANL-0038 [implemented, violated]
`ClaudeCliBackend.constructor` only works when `settings` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.constructor -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:142-145](../../../src/backends/claude-cli/claude-cli-backend.ts#L142-L145)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0038.md -->

#### ClaudeCliBackend.run <!-- predictable:group -->

##### ANL-0039 [implemented, verified]
`ClaudeCliBackend.run` only works when the `signal` of `request` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il2.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:147-218](../../../src/backends/claude-cli/claude-cli-backend.ts#L147-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0039.md -->

##### ANL-0040 [implemented, verified]
`ClaudeCliBackend.run` only works when `startError` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:147-218](../../../src/backends/claude-cli/claude-cli-backend.ts#L147-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0040.md -->

##### ANL-0041 [implemented, verified]
`ClaudeCliBackend.run` only works when `events` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il3.null-dereference -->

<!-- predictable:sibling-vcs=il4.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:147-218](../../../src/backends/claude-cli/claude-cli-backend.ts#L147-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0041.md -->
