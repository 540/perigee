---
predictable: spec
---
## Specification Details
- **ID:** SPEC-067
- **Name:** backends/fake-backend.ts

### Description
<!-- predictable:module-summary=FakeBackend is a test double that simulates a coding agent backend, letting workflows be driven through runs without invoking a real CLI tool like Claude, Codex, or Opencode. -->
**Areas:** Testing Fakes

`fake-backend.ts` — Fake-backend. Checks: “`FakeBackend.constructor` only works when `_pattern` is not null.” 1 requirement: 1 verified.

### Types

`FakeBackend` — Declares 3 operations:
- `constructor`(`respond`, `_pattern`) — requires `_pattern` is not null [verified]
- `maxInFlight` — read-only, no requirement inferred
- `run`(`request`) — no requirement inferred

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state.

On the cards: `read-only` — read as a property, never called: writing it as a call is a `TypeError`. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Analysis

#### FakeBackend.constructor <!-- predictable:group -->

##### ANL-0046 [implemented, verified]
`FakeBackend.constructor` only works when `_pattern` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=FakeBackend.constructor -->

<!-- predictable:vc=il1.null-dereference -->

<!-- predictable:sibling-vcs=il2.null-dereference il3.null-dereference il4.null-dereference -->

- **Code locations:** [src/backends/fake-backend.ts:16-20](../../src/backends/fake-backend.ts#L16-L20)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-067/ANL-0046.md -->
