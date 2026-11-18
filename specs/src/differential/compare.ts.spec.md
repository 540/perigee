---
predictable: spec
---
## Specification Details
- **ID:** SPEC-007
- **Name:** src/differential/compare.ts

### Description
<!-- predictable:module-summary=Compares two workflow runs (or run outputs) to detect and surface differences, such as locating corresponding Claude Code agent runs for comparison. -->
**Areas:** Differential

`compare.ts` — Compare. Checks: “`locateClaudeCodeRun` throws `Error` unless the `length` of `calls` is not equal to 0.” and 1 more. 2 requirements: 2 verified. 4 stated failures.

### Declarations

`compare` — Declares 10 functions:
- `withoutSummary`(`_pattern`) — internal, no requirement inferred
- `unique`(`values`) — internal, no requirement inferred
- `observeClaudeCode`(`journal`, `state`) — no requirement inferred
- `observePerigeo`(`journal`) — no requirement inferred
- `show`(`value`) — internal, no requirement inferred
- `compare`(`claudeCode`, `perigeo`) — no requirement inferred
- `formatTable`(`rows`) — no requirement inferred
- `contentOf`(`events`, `type`) — internal, no requirement inferred
- `textOf`(`result`) — internal, no requirement inferred
- `locateClaudeCodeRun`(`stream`) — requires the `length` of `calls` is not equal to 0 [verified]; the `length` of `calls` is equal to 0 or `runId` is not null [verified]; can be rejected with the error "el orquestador de claude -p no llamó a la herramienta Workflow; respondió:" when `the length of the calls equals 0`; can be rejected with the error "la herramienta Workflow no lanzó la ejecución:" when `the run id equals the undefined`; can fail with the error "el orquestador de claude -p no reanudó"; can fail with the error `Error` — one of 3 ways `locateClaudeCodeRun` can raise this error, each with its own row

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### compare.locateClaudeCodeRun <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
When `locateClaudeCodeRun` is called, if `the length of the calls equals 0` then the call is rejected with the error "el orquestador de claude -p no llamó a la herramienta Workflow; respondió:".

<!-- predictable:inferred -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/REQ-0001.md -->

##### REQ-0002 [implemented, stated-failure]
When `locateClaudeCodeRun` is called, if `the run id equals the undefined` then the call is rejected with the error "la herramienta Workflow no lanzó la ejecución:".

<!-- predictable:inferred -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/REQ-0002.md -->

##### REQ-0003 [implemented, stated-failure]
Calling `locateClaudeCodeRun` can fail with the error "el orquestador de claude -p no reanudó".

<!-- predictable:inferred -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/REQ-0003.md -->

### Analysis

#### compare.locateClaudeCodeRun <!-- predictable:group -->

##### ANL-0027 [implemented, verified]
`locateClaudeCodeRun` throws `Error` unless the `length` of `calls` is not equal to 0 — one of 3 ways `locateClaudeCodeRun` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`compare.locateClaudeCodeRun` only works when the `length` of `calls` is not equal to 0. -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/ANL-0027.md -->

##### ANL-0028 [implemented, verified]
`locateClaudeCodeRun` throws `Error` unless the `length` of `calls` is equal to 0 or `runId` is not null — one of 3 ways `locateClaudeCodeRun` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

<!-- predictable:vc=il2.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`compare.locateClaudeCodeRun` only works when the `length` of `calls` is equal to 0 or `runId` is not null. -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/ANL-0028.md -->

##### ANL-0029 [implemented, stated-failure]
Calling `locateClaudeCodeRun` can fail with the error `Error` — one of 3 ways `locateClaudeCodeRun` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=compare.locateClaudeCodeRun -->

<!-- predictable:vc=il3.domain-guard -->

<!-- predictable:throws=Error -->

- **Code locations:** [src/differential/compare.ts:133-152](../../../src/differential/compare.ts#L133-L152)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-007/ANL-0029.md -->
