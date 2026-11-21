---
predictable: spec
---
## Specification Details
- **ID:** SPEC-057
- **Name:** cli/watch.ts

### Description
<!-- predictable:module-summary=The Watch module implements the CLI's live progress-following feature, letting a user attach to a run and stream its journal output to the terminal as it executes. -->
**Areas:** Run Watching

Both views name an agent by its `label`, else its `agentId`, followed by the `backend` of its journal event when the event records one (`exec` for an agent that an exec rule ran). Both views show each `unmatched-route` event as `<section>[<index>] <match as JSON>`: `renderLine` as its detail, `renderTree` as a line `unmatched route …`.

`watch.ts` — Watch. REFUTED: “`watchRun` throws `Error` unless `existsSync`(the value of `join`(`runDir`, "journal.jsonl")) returns true.” 1 requirement: 1 violated. 1 stated failure.

### Declarations

`watch` — Declares 10 functions:
- `seconds`(`ms`) — internal, no requirement inferred
- `agentName`(`event`) — internal, no requirement inferred
- `usage`(`event`) — internal, no requirement inferred
- `agentOutcome`(`event`) — internal, no requirement inferred
- `formatValue`(`value`) — internal, no requirement inferred
- `runEnd`(`event`) — internal, no requirement inferred
- `unmatchedRoute`(`event`) — internal, no requirement inferred
- `renderLine`(`event`) — no requirement inferred
- `renderTree`(`runId`, `state`, `events`, `now`) — no requirement inferred
- `watchRun`(`runDir`, `_pattern`) — requires `existsSync`(the value of `join`(`runDir`, "journal.jsonl")) returns true [violated]; can fail with the error "unknown run:"

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### watch.watchRun <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `watchRun` can fail with the error "unknown run:".

<!-- predictable:inferred -->

<!-- predictable:subject=watch.watchRun -->

- **Code locations:** [src/cli/watch.ts:66-83](../../src/cli/watch.ts#L66-L83)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-057/REQ-0001.md -->

### Analysis

#### watch.watchRun <!-- predictable:group -->

##### ANL-0054 [implemented, violated]
`watchRun` throws `Error` unless `existsSync`(the value of `join`(`runDir`, "journal.jsonl")) returns true.

<!-- predictable:analysis -->

<!-- predictable:subject=watch.watchRun -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`watch.watchRun` only works when `existsSync`(the value of `join`(`runDir`, "journal.jsonl")) returns true. -->

- **Code locations:** [src/cli/watch.ts:66-83](../../src/cli/watch.ts#L66-L83)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-057/ANL-0054.md -->
