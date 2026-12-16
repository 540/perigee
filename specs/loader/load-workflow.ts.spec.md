---
predictable: spec
---
## Specification Details
- **ID:** SPEC-060
- **Name:** loader/load-workflow.ts

### Description
<!-- predictable:module-summary=Load-workflow parses and validates a workflow script file and its metadata, producing a loaded workflow representation used by the runner, resume, and listing commands. -->
**Areas:** Workflow Loader

Load-workflow parses and validates a workflow script file and its metadata, producing a loaded workflow representation used by the runner, resume, and listing commands.

parseWorkflow(source, filename) parses the source as a JavaScript module. A syntax error is thrown as a SyntaxError whose message starts with the filename and the line and column of the defect. The script must contain an exported variable declaration (export const, export let or export var) with a declarator named meta that has an initializer. Anything else fails with '<filename>: missing export const meta': no such export, export function meta, export class meta, export { meta } of a local variable, or a meta declarator without an initializer. When the exported declaration declares several variables, meta is read from its own declarator, not from the first one. The initializer of meta must be a pure literal — no variables, calls, spreads or template substitutions — otherwise it fails with '<filename>: meta must be a pure literal'. The literal must be an object: null, a number, a string or an array fails with '<filename>: meta must be an object literal'. meta.name and meta.description are required strings; a missing or non-string one fails with '<filename>: meta.<field> is required and must be a string'. A meta.runtime of 'perigee' is refused at load with an error naming the file and saying that this contract level is not available yet in this version. loadWorkflow(path) reads the file and delegates to parseWorkflow with the resolved path as filename.

### Declarations

`load-workflow` — Declares 6 functions:
- `literalValue`(`node`, `filename`) (internal), `validateMeta`(`meta`, `filename`) — can fail with the error `Error`
- `isMetaExport`(`node`) — internal, no requirement inferred
- `parseProgram`(`source`, `filename`) — internal; can fail with the error `SyntaxError`
- `parseWorkflow`(`source`, `filename`) — can be rejected with the error "Error" when `the init equals null`; can be rejected with the error "SyntaxError" — it delegates to `parseProgram`, which enforces that precondition; can be rejected with the error "Error" — it delegates to `validateMeta`, which enforces that precondition; can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition
- `loadWorkflow`(`path`) — can be rejected with the error "Error" — it delegates to `parseWorkflow`, which enforces that precondition; can be rejected with the error "SyntaxError" — it delegates to `parseProgram`, which enforces that precondition; can be rejected with the error "Error" — it delegates to `validateMeta`, which enforces that precondition; can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition

`literalValue` — Declares 1 operation: `lambda`(`element`).

Requires of its callers (2) — a `[violated]` one has a case where it fails:
- for `lambda_22_31`: it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement") [violated]
- for `lambda_22_31`: it is not the case that (it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement") and the `type` of `element` is not equal to "Literal") [violated]

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented. A row that refuses through a function it calls names it under Enforced by.

**Enforced by** names the function that performs the check, on whatever row carries it: the tag says what the analysis could settle, not whether a check exists.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### load-workflow.literalValue <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `literalValue` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».literalValue -->

- **Code locations:** [src/loader/load-workflow.ts:14-38](../../src/loader/load-workflow.ts#L14-L38)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0001.md -->

#### literalValue.lambda_22_31 <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
Calling `lambda_22_31` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=literalValue.lambda_22_31 -->

- **Code locations:** [src/loader/load-workflow.ts:22-25](../../src/loader/load-workflow.ts#L22-L25)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0002.md -->

##### REQ-0007 [implemented, stated-failure]
Calling `lambda_22_31` can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=literalValue.lambda_22_31 -->

- **Code locations:** [src/loader/load-workflow.ts:22-25](../../src/loader/load-workflow.ts#L22-L25)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0007.md -->

#### literalValue.lambda_28_28 <!-- predictable:group -->

##### REQ-0003 [implemented, stated-failure]
Calling `lambda_28_28` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=literalValue.lambda_28_28 -->

- **Code locations:** [src/loader/load-workflow.ts:28-34](../../src/loader/load-workflow.ts#L28-L34)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0003.md -->

##### REQ-0008 [implemented, stated-failure]
Calling `lambda_28_28` can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=literalValue.lambda_28_28 -->

- **Code locations:** [src/loader/load-workflow.ts:28-34](../../src/loader/load-workflow.ts#L28-L34)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0008.md -->

#### load-workflow.parseProgram <!-- predictable:group -->

##### REQ-0004 [implemented, stated-failure]
Calling `parseProgram` can fail with the error `SyntaxError`.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».parseProgram -->

- **Code locations:** [src/loader/load-workflow.ts:46-53](../../src/loader/load-workflow.ts#L46-L53)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0004.md -->

#### load-workflow.parseWorkflow <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
When `parseWorkflow` is called, if `the init equals null` then the call is rejected with the error "Error".

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».parseWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:71-88](../../src/loader/load-workflow.ts#L71-L88)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0005.md -->

##### REQ-0013 [implemented, stated-failure]
Calling `parseWorkflow` can be rejected with the error "SyntaxError" — it delegates to `parseProgram`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».parseWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:71-88](../../src/loader/load-workflow.ts#L71-L88)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0013.md -->

##### REQ-0014 [implemented, stated-failure]
Calling `parseWorkflow` can be rejected with the error "Error" — it delegates to `validateMeta`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».parseWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:71-88](../../src/loader/load-workflow.ts#L71-L88)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0014.md -->

##### REQ-0015 [implemented, stated-failure]
Calling `parseWorkflow` can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».parseWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:71-88](../../src/loader/load-workflow.ts#L71-L88)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0015.md -->

#### load-workflow.validateMeta <!-- predictable:group -->

##### REQ-0006 [implemented, stated-failure]
Calling `validateMeta` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».validateMeta -->

- **Code locations:** [src/loader/load-workflow.ts:55-69](../../src/loader/load-workflow.ts#L55-L69)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0006.md -->

#### load-workflow.loadWorkflow <!-- predictable:group -->

##### REQ-0009 [implemented, stated-failure]
Calling `loadWorkflow` can be rejected with the error "Error" — it delegates to `parseWorkflow`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».loadWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:90-93](../../src/loader/load-workflow.ts#L90-L93)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0009.md -->

##### REQ-0010 [implemented, stated-failure]
Calling `loadWorkflow` can be rejected with the error "SyntaxError" — it delegates to `parseProgram`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».loadWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:90-93](../../src/loader/load-workflow.ts#L90-L93)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0010.md -->

##### REQ-0011 [implemented, stated-failure]
Calling `loadWorkflow` can be rejected with the error "Error" — it delegates to `validateMeta`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».loadWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:90-93](../../src/loader/load-workflow.ts#L90-L93)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0011.md -->

##### REQ-0012 [implemented, stated-failure]
Calling `loadWorkflow` can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«load-workflow».loadWorkflow -->

- **Code locations:** [src/loader/load-workflow.ts:90-93](../../src/loader/load-workflow.ts#L90-L93)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/REQ-0012.md -->

### Analysis

#### literalValue.lambda_22_31 <!-- predictable:group -->

##### ANL-0060 [implemented, violated]
`lambda` throws `Error` when `element` is null or the `type` of `element` is equal to "SpreadElement" — one of 2 ways `lambda_22_31` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=literalValue.lambda_22_31 -->

<!-- predictable:vc=il1.self-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`literalValue.lambda_22_31` only works when it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement"). -->

- **Code locations:** [src/loader/load-workflow.ts:22-25](../../src/loader/load-workflow.ts#L22-L25)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/ANL-0060.md -->

##### ANL-0061 [implemented, violated]
`lambda` throws `Error` when it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement") and the `type` of `element` is not equal to "Literal" — one of 2 ways `lambda_22_31` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=literalValue.lambda_22_31 -->

<!-- predictable:vc=il2.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`literalValue.lambda_22_31` only works when it is not the case that (it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement") and the `type` of `element` is not equal to "Literal"). -->

- **Code locations:** [src/loader/load-workflow.ts:22-25](../../src/loader/load-workflow.ts#L22-L25)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-060/ANL-0061.md -->

- **Enforced by:** `load-workflow.literalValue`
