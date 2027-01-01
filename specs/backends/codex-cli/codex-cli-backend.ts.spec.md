---
predictable: spec
---
## Specification Details
- **ID:** SPEC-054
- **Name:** backends/codex-cli/codex-cli-backend.ts

### Description
<!-- predictable:module-summary=This module implements the backend adapter that runs workflow agents through the Codex command line tool, translating Codex CLI events and usage data into the workflow runtime's backend interface. -->
**Areas:** Codex CLI Backend

`CodexCliBackend` gives the model of the request to `codex exec -m`, and gives no `-m` when the request has no model. The backend passes the model of the request as written, with no alias map: a Claude model name such as `haiku` reaches the CLI unchanged and fails there with the normal error of the CLI. The usage records that same model. When `language` is not `null`, the developer instructions of every turn ask the agent to write in that language, before the definition of the agent; with `null` they do not name a language. A `codex` that exits before it reads the prompt closes stdin; the backend ignores that write error and names the failure from the exit, so perigee does not crash.

### Declarations

`CodexCliBackend` — Declares 6 operations:
- `constructor`(`settings`) — requires `settings` is not null [violated]
- `run`(`request`) — requires the `code` of `exit` is equal to 0 and the `errors` of `work` is missing or falsy and the `message` of `work` is not null [verified]; it is not the case that (it is not the case that (the `code` of `exit` is not equal to 0 or the `errors` of `work` is present and is not falsy or the `message` of `work` is null) and the `schema` of `request` is present and is not falsy and `threadId` is missing or falsy) [verified]; can fail with the error "#unclassified"; can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition; can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition; can be rejected with the error "BackendError" — it delegates to `«#format»`, which enforces that precondition; can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition
- `#format`(`request`, `threadId`, `schemaFile`, `work`) — no requirement inferred
- `#read`(`exit`, `request`) — no requirement inferred
- `#unclassified`(`exit`, `request`, `message`) — no requirement inferred
- `#exec`(`args`, `prompt`, `request`, `timeoutMs`) — no requirement inferred

A `[verified]` requirement is one the operation checks itself.

`codex-cli-backend` — Declares 17 functions:
- `repairPrompt`(`problem`) — no requirement inferred
- `tomlString`(`text`) — internal, no requirement inferred
- `developerInstructions`(`_pattern`) — internal; can be rejected with the error "BackendError" when `the instructions equals the undefined`
- `writeSchema`(`schema`) — internal, no requirement inferred
- `sessionArgs`(`request`, `settings`) (internal), `workArgs`(`request`, `settings`), `formatArgs`(`request`, `settings`, `threadId`, `schemaFile`) — can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition
- `parseEvents`(`stdout`) — internal, no requirement inferred
- `errorMessages`(`events`) — internal, no requirement inferred
- `finalMessage`(`events`) — internal, no requirement inferred
- `threadIdOf`(`events`) — internal, no requirement inferred
- `tokensOf`(`usage`) — internal, no requirement inferred
- `toolItemsOf`(`events`) — internal, no requirement inferred
- `threadUsageOf`(`turns`) — internal, no requirement inferred
- `usageOf`(`turns`, `model`) — internal, no requirement inferred
- `parseOutput`(`text`) — internal, no requirement inferred
- `formatted`(`exit`, `turn`, `schema`) — internal, no requirement inferred

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other 2.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.

`falsy` is JavaScript's word for a value that counts as false in a condition: `false`, `0`, an empty string, `null`, `undefined` or `NaN`. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### CodexCliBackend.run <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `run` can fail with the error "#unclassified".

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.run -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0001.md -->

##### REQ-0006 [implemented, stated-failure]
Calling `run` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.run -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0006.md -->

##### REQ-0007 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.run -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0007.md -->

##### REQ-0008 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `«#format»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.run -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0008.md -->

##### REQ-0009 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.run -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0009.md -->

#### CodexCliBackend.#format <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
Calling `«#format»` can fail with the error `BackendError`.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#format» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:225-249](../../../src/backends/codex-cli/codex-cli-backend.ts#L225-L249)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0002.md -->

##### REQ-0010 [implemented, stated-failure]
Calling `«#format»` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#format» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:225-249](../../../src/backends/codex-cli/codex-cli-backend.ts#L225-L249)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0010.md -->

##### REQ-0011 [implemented, stated-failure]
Calling `«#format»` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#format» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:225-249](../../../src/backends/codex-cli/codex-cli-backend.ts#L225-L249)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0011.md -->

##### REQ-0012 [implemented, stated-failure]
Calling `«#format»` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#format» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:225-249](../../../src/backends/codex-cli/codex-cli-backend.ts#L225-L249)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0012.md -->

#### CodexCliBackend.#read <!-- predictable:group -->

##### REQ-0003 [implemented, stated-failure]
When `«#read»` is called, if `the events equals null` then the call is rejected with the error "#unclassified".

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#read» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:251-260](../../../src/backends/codex-cli/codex-cli-backend.ts#L251-L260)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0003.md -->

##### REQ-0004 [implemented, stated-failure]
Calling `«#read»` can fail with the error `BackendError`.

<!-- predictable:inferred -->

<!-- predictable:subject=CodexCliBackend.«#read» -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:251-260](../../../src/backends/codex-cli/codex-cli-backend.ts#L251-L260)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0004.md -->

#### codex-cli-backend.developerInstructions <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
When `developerInstructions` is called, if `the instructions equals the undefined` then the call is rejected with the error "BackendError".

<!-- predictable:inferred -->

<!-- predictable:subject=«codex-cli-backend».developerInstructions -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:69-74](../../../src/backends/codex-cli/codex-cli-backend.ts#L69-L74)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0005.md -->

#### codex-cli-backend.formatArgs <!-- predictable:group -->

##### REQ-0013 [implemented, stated-failure]
Calling `formatArgs` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«codex-cli-backend».formatArgs -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:106-114](../../../src/backends/codex-cli/codex-cli-backend.ts#L106-L114)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0013.md -->

#### codex-cli-backend.sessionArgs <!-- predictable:group -->

##### REQ-0014 [implemented, stated-failure]
Calling `sessionArgs` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«codex-cli-backend».sessionArgs -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:82-94](../../../src/backends/codex-cli/codex-cli-backend.ts#L82-L94)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0014.md -->

#### codex-cli-backend.workArgs <!-- predictable:group -->

##### REQ-0015 [implemented, stated-failure]
Calling `workArgs` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=«codex-cli-backend».workArgs -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:96-104](../../../src/backends/codex-cli/codex-cli-backend.ts#L96-L104)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/REQ-0015.md -->

### Analysis

#### CodexCliBackend.constructor <!-- predictable:group -->

##### ANL-0042 [implemented, violated]
`CodexCliBackend.constructor` only works when `settings` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=CodexCliBackend.constructor -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:199-202](../../../src/backends/codex-cli/codex-cli-backend.ts#L199-L202)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/ANL-0042.md -->

#### CodexCliBackend.run <!-- predictable:group -->

##### ANL-0043 [implemented, verified]
`CodexCliBackend.run` only works when the `code` of `exit` is equal to 0 and the `errors` of `work` is missing or falsy and the `message` of `work` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=CodexCliBackend.run -->

<!-- predictable:vc=il1.domain-guard -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/ANL-0043.md -->

##### ANL-0044 [implemented, verified]
`CodexCliBackend.run` only works when it is not the case that (it is not the case that (the `code` of `exit` is not equal to 0 or the `errors` of `work` is present and is not falsy or the `message` of `work` is null) and the `schema` of `request` is present and is not falsy and `threadId` is missing or falsy).

<!-- predictable:analysis -->

<!-- predictable:subject=CodexCliBackend.run -->

<!-- predictable:vc=il2.domain-guard -->

- **Code locations:** [src/backends/codex-cli/codex-cli-backend.ts:204-223](../../../src/backends/codex-cli/codex-cli-backend.ts#L204-L223)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-054/ANL-0044.md -->
