---
predictable: spec
---
## Specification Details
- **ID:** SPEC-011
- **Name:** src/backends/codex-cli/strict-schema.ts

### Description
<!-- predictable:module-summary=This module defines a strict JSON Schema type and utilities for normalizing schemas by removing spuriously added nulls, used by the Codex CLI backend when formatting and writing agent output schemas. -->
**Areas:** Codex CLI Backend

`strict-schema.ts` — Strict-schema. Observed: “`strictSchema` can recurse forever along `items`.” 2 requirements: 2 violated.

### Declarations

`strict-schema` — Declares 11 functions:
- `isSchema`(`value`) — internal, no requirement inferred
- `nullable`(`schema`) — internal, no requirement inferred
- `requiredOf`(`schema`) — internal, no requirement inferred
- `constrainsParent`(`branch`) — internal, no requirement inferred
- `mapSchemas`(`schemas`, `convert`) — internal, no requirement inferred
- `strictCombinators`(`schema`) — internal, no requirement inferred
- `strictDefinitions`(`schema`) — internal, no requirement inferred
- `strictSchema`(`schema`) — `strictSchema` can recurse forever along `items`
- `alternatives`(`schema`) — internal, no requirement inferred
- `anyOf`(`schemas`) — internal, no requirement inferred
- `withoutAddedNulls`(`schema`, `value`) — no requirement inferred

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Analysis

#### strict-schema.strictSchema <!-- predictable:group -->

##### ANL-0052 [implemented, violated]
The recursion precondition must hold.

<!-- predictable:analysis -->

<!-- predictable:subject=strict-schema.strictSchema -->

<!-- predictable:vc=il1.recursion -->

- **Code locations:** [src/backends/codex-cli/strict-schema.ts:36-51](../../../../src/backends/codex-cli/strict-schema.ts#L36-L51)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-011/ANL-0052.md -->

### Behaviours

#### strict-schema.strictSchema <!-- predictable:group -->

##### BEH-0001 [implemented, violated]
`strictSchema` can recurse forever along `items`. `strictSchema` returns only where the chain along `items` ends. An object pointing back at itself or an earlier one means it never ends, and the stack overflows. Safe to rely on when some path returns without calling the function again, and every recursive call moves its arguments toward it.

<!-- predictable:behaviour -->

<!-- predictable:subject=strict-schema.strictSchema -->

<!-- predictable:vc=site.recursion-along-unproven-link.items.31d18602 -->

- **Code locations:** [src/backends/codex-cli/strict-schema.ts:36-51](../../../../src/backends/codex-cli/strict-schema.ts#L36-L51)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-011/BEH-0001.md -->
