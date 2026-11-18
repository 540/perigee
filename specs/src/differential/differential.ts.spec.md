---
predictable: spec
---
## Specification Details
- **ID:** SPEC-013
- **Name:** src/differential/differential.ts

### Description
<!-- predictable:module-summary=Documents the Differential module, which compares two workflow runs or outputs to surface what changed between them, reading run-directory journal data such as claudeCode and perigeoJournal sides. -->
**Areas:** Differential

`differential.ts` — Differential. Observed: “`JSON.parse(…)` is assumed to be an object.” 1 requirement: 1 violated.

### Declarations

`differential` — Declares 6 functions:
- `parseLines`(`text`) — internal, no requirement inferred
- `orchestratorPrompt`(`work`) — internal, no requirement inferred
- `claudeCodeSide`(`work`) — internal, no requirement inferred
- `perigeoSide`(`work`, `home`) — internal, no requirement inferred
- `record`(`_pattern`) — internal, no requirement inferred
- `differential`(`_pattern`) — internal; `JSON.parse(…)` is assumed to be an object

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Behaviours

#### differential.differential <!-- predictable:group -->

##### BEH-0004 [implemented, violated]
`JSON.parse(…)` is assumed to be an object. The parsed text could be `null`, a list or a number. The request then fails instead of being rejected. Safe to rely on when the parse result's shape is checked before it is used as an object, or the failure is handled.

<!-- predictable:behaviour -->

<!-- predictable:subject=differential.differential -->

<!-- predictable:vc=site.payload-shape-assumed.JSON-parse---.8522f176 -->

- **Code locations:** [src/differential/differential.ts:71-94](../../../src/differential/differential.ts#L71-L94)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-013/BEH-0004.md -->
