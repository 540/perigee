---
predictable: spec
---
## Specification Details
- **ID:** SPEC-091
- **Name:** runtime/route-agent.ts

### Description
<!-- predictable:module-summary=Documents route-agent.ts, which selects the backend and model to use for a given agent based on configured routing rules, raising a routing error when no matching backend rule is found. -->
**Areas:** Agent Routes

The model of an agent is the `model` of the rule, else `callModel`, else the default model of the target backend. `routeAgent` never translates a model name. A rule with no `backend` sends the agent to `defaultRoute`, which the run builds from `claude-cli`.

A rule with `exec` gives a new `ExecBackend` (`src/exec/exec-backend.ts`) named `exec rule <match as JSON>` and no model; `callModel`, `defaultRoute` and `backends` have no effect on it.

`route-agent.ts` — Route-agent. Can fail: “`routeAgent` can fail with the error "routes: backend".” 1 requirement: 1 verified. 2 stated failures.

### Declarations

`route-agent` — Declares 1 function:
- `routeAgent`(`rule`, `callModel`, `defaultRoute`, `backends`) — can fail with the error "routes: backend"; can fail with the error `Error`

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other one. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### route-agent.routeAgent <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `routeAgent` can fail with the error "routes: backend".

<!-- predictable:inferred -->

<!-- predictable:subject=«route-agent».routeAgent -->

- **Code locations:** [src/runtime/route-agent.ts:8-17](../../src/runtime/route-agent.ts#L8-L17)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-091/REQ-0001.md -->

### Analysis

#### route-agent.routeAgent <!-- predictable:group -->

##### ANL-0077 [implemented, stated-failure]
Calling `routeAgent` can fail with the error `Error`.

<!-- predictable:analysis -->

<!-- predictable:subject=route-agent.routeAgent -->

<!-- predictable:vc=il4.domain-guard -->

<!-- predictable:throws=Error -->

- **Code locations:** [src/runtime/route-agent.ts:8-17](../../src/runtime/route-agent.ts#L8-L17)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-091/ANL-0077.md -->

##### ANL-0078 [implemented, verified]
`rule` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=route-agent.routeAgent -->

<!-- predictable:vc=il1.null-dereference -->

<!-- predictable:sibling-vcs=il2.null-dereference il3.null-dereference il5.null-dereference -->

- **Code locations:** [src/runtime/route-agent.ts:8-17](../../src/runtime/route-agent.ts#L8-L17)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-091/ANL-0078.md -->
