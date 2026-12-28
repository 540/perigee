---
predictable: spec
---
## Specification Details
- **ID:** SPEC-063
- **Name:** backends/codex-cli/strict-schema.ts

### Description
<!-- predictable:module-summary=Provides a schema-tightening utility that normalizes a JSON-like schema by stripping nulls added during generation, used by the Codex CLI backend when formatting and writing agent schemas. -->
**Areas:** Codex CLI Backend

`strict-schema.ts` adapts a JSON Schema to the strict structured-output mode of `codex exec` and undoes, in the answer, the nulls that adaptation adds. `strictSchema(schema)` returns any value that is not a plain object unchanged. For an object schema with `properties`, it lists every property in `required`, wraps each property that the original `required` did not list in `{ anyOf: [<property>, { type: "null" }] }`, and sets `additionalProperties: false`; a property named `properties` is treated as a property, not as a keyword. It applies the same conversion to `items`, to the schemas under `$defs` and `definitions`, and to the branches of `anyOf`, `oneOf` and `allOf`. A combinator is dropped whole when one of its branches has no `type` and only constrains the parent through `properties` or `required`. `withoutAddedNulls(schema, value)` walks the value against the schema and its combinator branches and removes each field whose value is `null` when some branch declares that property and none of the declaring branches requires it; a `null` that a declaring branch requires is kept, and arrays are walked item by item against the `items` of the branches.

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

##### ANL-0045 [implemented, violated]
The recursion precondition must hold.

<!-- predictable:analysis -->

<!-- predictable:subject=strict-schema.strictSchema -->

<!-- predictable:vc=il1.recursion -->

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-063/ANL-0045.md -->

### Behaviours

#### strict-schema.strictSchema <!-- predictable:group -->

##### BEH-0001 [implemented, violated]
`strictSchema` can recurse forever along `items`. `strictSchema` returns only where the chain along `items` ends. An object pointing back at itself or an earlier one means it never ends, and the stack overflows. Safe to rely on when some path returns without calling the function again, and every recursive call moves its arguments toward it.

<!-- predictable:behaviour -->

<!-- predictable:subject=strict-schema.strictSchema -->

<!-- predictable:vc=site.recursion-along-unproven-link.items.31d18602 -->

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-063/BEH-0001.md -->
