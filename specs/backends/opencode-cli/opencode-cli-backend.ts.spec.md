---
predictable: spec
---
## Specification Details
- **ID:** SPEC-055
- **Name:** backends/opencode-cli/opencode-cli-backend.ts

### Description
<!-- predictable:module-summary=Implements the Opencode CLI backend, running workflow agents through the Opencode command line tool and translating its events and errors, including dedicated handling for rate-limit conditions. -->
**Areas:** Opencode CLI Backend

`modelRef` gives the model of the request to `opencode run --model`, joined to the variant of the effort with `#`, and gives no `--model` when the request has no model. The backend passes the model of the request as written, with no alias map: a Claude model name such as `haiku` reaches the CLI unchanged and fails there with the normal error of the CLI. The usage records that same model. A `opencode` that exits before it reads the prompt closes stdin; the backend ignores that write error and names the failure from the exit, so perigee does not crash.

`opencode` has no setting for the language of the answers. When `language` is not `null`, the backend writes `languageNote(language)` to a temporary file and adds it to the `instructions` of the config, so every turn has it and the prompt does not change. With an `agentType`, that file also has the skill note before it and the definition of the agent after it. The backend removes the file when the run ends.

### Declarations

`RateLimited` — Declares 1 operation:
- `constructor`(`message`, `retryAfterMs`, `resumable`) — requires `settings` is not null [violated]

A `[verified]` requirement is one the operation checks itself.

`OpencodeCliBackend` — Declares 6 operations:
- `constructor`(`settings`) — requires `settings` is not null [violated]
- `run`(`request`) — requires the `schema` of `request` is present and is not falsy or the `message` of `work` is not null [verified]; the `schema` of `request` is missing or falsy or the `ok` of `result` is present and is not falsy or `attempt` is not equal to 3 and the `sessionId` of `work` is present and is not falsy [verified]; can fail with the error `BackendError`; can be rejected with the error "BackendError" — it delegates to `configContent`, which enforces that precondition; can be rejected with the error "BackendError" — it delegates to `«#turn»`, which enforces that precondition; can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition; can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition; can be rejected with the error "RateLimited" — it delegates to `«#read»`, which enforces that precondition
- `#turn`(`request`, `config`, `prompt`, `sessionId`) — no requirement inferred
- `#read`(`exit`, `request`) — no requirement inferred
- `#unclassified`(`exit`, `request`, `message`) — no requirement inferred
- `#exec`(`args`, `prompt`, `request`, `config`) — no requirement inferred

A `[verified]` requirement is one the operation checks itself.

`opencode-cli-backend` — Declares 16 functions:
- `retryAfterMs`(`headers`) — internal, no requirement inferred
- `sleep`(`ms`, `signal`) — internal, no requirement inferred
- `schemaInstruction`(`schema`) — no requirement inferred
- `repairPrompt`(`problem`, `schema`) — no requirement inferred
- `agentName`(`agentType`) — internal, no requirement inferred
- `configContent`(`_pattern`) — can be rejected with the error "BackendError" when `the system equals the undefined`; can fail with the error `error`
- `modelRef`(`request`, `settings`) — internal, no requirement inferred
- `runArgs`(`request`, `settings`, `sessionId`) — internal, no requirement inferred
- `workPrompt`(`request`) — internal, no requirement inferred
- `parseEvents`(`stdout`) — internal, no requirement inferred
- `stepsOf`(`turns`) — internal, no requirement inferred
- `toolCallsOf`(`turns`) — internal, no requirement inferred
- `usageOf`(`turns`, `model`) — internal, no requirement inferred
- `lastText`(`events`) — internal, no requirement inferred
- `extractJson`(`text`) — no requirement inferred
- `formatted`(`turn`, `schema`) — internal, no requirement inferred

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

#### OpencodeCliBackend.run <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `run` can fail with the error `BackendError`.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0001.md -->

##### REQ-0007 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `configContent`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0007.md -->

##### REQ-0008 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `«#turn»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0008.md -->

##### REQ-0009 [implemented, stated-failure]
Calling `run` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0009.md -->

##### REQ-0010 [implemented, stated-failure]
Calling `run` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0010.md -->

##### REQ-0011 [implemented, stated-failure]
Calling `run` can be rejected with the error "RateLimited" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.run -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0011.md -->

#### OpencodeCliBackend.#read <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
When `«#read»` is called, if `the events equals null OR the error is not null OR the code of the exit is not 0` then the call is rejected with the error "#unclassified".

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#read» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:276-304](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L276-L304)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0002.md -->

##### REQ-0003 [implemented, stated-failure]
Calling `«#read»` can fail with the error `BackendError`.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#read» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:276-304](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L276-L304)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0003.md -->

##### REQ-0004 [implemented, stated-failure]
When `«#read»` is called, if `the error is not null AND the status equals 429` then the call is rejected with the error "RateLimited".

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#read» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:276-304](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L276-L304)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0004.md -->

#### OpencodeCliBackend.#turn <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
Calling `«#turn»` can fail with the error `BackendError`.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#turn» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:252-274](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L252-L274)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0005.md -->

##### REQ-0012 [implemented, stated-failure]
Calling `«#turn»` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#turn» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:252-274](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L252-L274)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0012.md -->

##### REQ-0013 [implemented, stated-failure]
Calling `«#turn»` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#turn» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:252-274](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L252-L274)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0013.md -->

##### REQ-0014 [implemented, stated-failure]
Calling `«#turn»` can be rejected with the error "RateLimited" — it delegates to `«#read»`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=OpencodeCliBackend.«#turn» -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:252-274](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L252-L274)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0014.md -->

#### opencode-cli-backend.configContent <!-- predictable:group -->

##### REQ-0006 [implemented, stated-failure]
When `configContent` is called, if `the system equals the undefined` then the call is rejected with the error "BackendError".

<!-- predictable:inferred -->

<!-- predictable:subject=«opencode-cli-backend».configContent -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:114-127](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L114-L127)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/REQ-0006.md -->

### Analysis

#### OpencodeCliBackend.constructor <!-- predictable:group -->

##### ANL-0047 [implemented, violated]
`OpencodeCliBackend.constructor` only works when `settings` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=OpencodeCliBackend.constructor -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:224-227](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L224-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0047.md -->

#### OpencodeCliBackend.run <!-- predictable:group -->

##### ANL-0048 [implemented, verified]
`run` throws `error` unless the `schema` of `request` is present and is not falsy or the `message` of `work` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=OpencodeCliBackend.run -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=error -->

<!-- predictable:canonical=`OpencodeCliBackend.run` only works when the `schema` of `request` is present and is not empty, zero or false or the `message` of `work` is not null. -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0048.md -->

##### ANL-0049 [implemented, verified]
`run` fails with "schema-mismatch" unless the `schema` of `request` is missing or falsy or the `ok` of `result` is present and is not falsy or `attempt` is not equal to 3 and the `sessionId` of `work` is present and is not falsy.

<!-- predictable:analysis -->

<!-- predictable:subject=OpencodeCliBackend.run -->

<!-- predictable:vc=il2.domain-guard -->

<!-- predictable:throws=schema-mismatch -->

<!-- predictable:canonical=`OpencodeCliBackend.run` only works when the `schema` of `request` is missing, empty, zero or false or the `ok` of `result` is present and is not empty, zero or false or `attempt` is not equal to 3 and the `sessionId` of `work` is present and is not empty, zero or false. -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:229-250](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L229-L250)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0049.md -->

#### opencode-cli-backend.configContent <!-- predictable:group -->

##### ANL-0050 [implemented, stated-failure]
Calling `configContent` can fail with the error `error`.

<!-- predictable:analysis -->

<!-- predictable:subject=opencode-cli-backend.configContent -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=error -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:114-127](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L114-L127)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0050.md -->

#### opencode-cli-backend.retryAfterMs <!-- predictable:group -->

##### ANL-0051 [implemented, verified]
`headers` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=opencode-cli-backend.retryAfterMs -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:82-85](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L82-L85)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0051.md -->

#### opencode-cli-backend.sleep <!-- predictable:group -->

##### ANL-0052 [implemented, verified]
`signal` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=opencode-cli-backend.sleep -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/opencode-cli/opencode-cli-backend.ts:87-94](../../../src/backends/opencode-cli/opencode-cli-backend.ts#L87-L94)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-055/ANL-0052.md -->
