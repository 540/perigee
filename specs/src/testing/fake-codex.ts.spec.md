---
predictable: spec
---
## Specification Details
- **ID:** SPEC-016
- **Name:** src/testing/fake-codex.ts

### Description
<!-- predictable:module-summary=Fake-codex is a test double that simulates the Codex CLI backend, playing back scripted call turns (events, delay, exit code) and recording invocation details so workflows can be tested without invoking the real Codex tool. -->
**Areas:** Testing Fakes

`fake-codex.ts` — Fake-codex. 1 requirement: 1 verified.

### Declarations

`fake-codex` — Declares 2 functions: `codexTurn`(`threadId`, `message`, `usage`, `tools`) and `fakeCodex`(`turns`).

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Analysis

#### fake-codex.codexTurn <!-- predictable:group -->

##### ANL-0051 [implemented, verified]
`tools` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=fake-codex.codexTurn -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/testing/fake-codex.ts:14-22](../../../src/testing/fake-codex.ts#L14-L22)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-016/ANL-0051.md -->
