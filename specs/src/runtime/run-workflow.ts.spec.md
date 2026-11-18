---
predictable: spec
---
## Specification Details
- **ID:** SPEC-010
- **Name:** src/runtime/run-workflow.ts

### Description
<!-- predictable:module-summary=Documents the run-workflow module, which executes a loaded workflow end to end by orchestrating agents, concurrency, timeouts, and resumable state. -->
**Areas:** Execution, Concurrency and Budget, Resume

`run-workflow.ts` — Run-workflow. Checks: “`agent.lambda_157_16` only works when `isolation` is null.” and 3 more. 8 requirements: 2 violated, 6 verified. 12 stated failures.

2 findings reachable from current code produced no requirement — on `nondeterministic` (1): the analysis reports a reachable failure; on `lambda_48_43` (1): the analysis reports a reachable failure.

### Declarations

`run-workflow` — Declares 9 functions:
- `unsupported`(`feature`) — internal, no requirement inferred
- `nestedWorkflow`() — internal; can fail with the error `unsupported`
- `nondeterministic`(`call`) — internal, no requirement inferred
- `sandboxClock`(`context`) — internal, no requirement inferred
- `checkItems`(`primitive`, `count`) — internal; can be rejected with the error "Error" when `the count is greater than 4096`
- `failureMessage`(`error`) — internal, no requirement inferred
- `settle`(`primitive`, `tasks`, `log`) — internal, no requirement inferred
- `concurrency`(`log`) — internal, no requirement inferred
- `runWorkflow`(`workflow`, `_pattern`) — can be rejected with the error "the subscription usage limit was reached: resume the run once it resets" when `the usage limit reached`; can fail with the error "usage-limit" — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here; can fail with the error `Error` — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here; `0` or `""` is treated as missing; `runInContext` can run attacker code

A `[verified]` requirement is one the operation checks itself.

`nondeterministic` — Declares 1 operation: `lambda`().

`sandboxClock` — Declares 1 operation: `construct`(`target`, `argArray`, `newTarget`).

`concurrency` — Declares 2 operations:
- `parallel`(`thunks`), `pipeline`(`items`, `stages`) — can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other 2.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### run-workflow.checkItems <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
When `checkItems` is called, if `the count is greater than 4096` then the call is rejected with the error "Error".

<!-- predictable:inferred -->

<!-- predictable:subject=«run-workflow».checkItems -->

- **Code locations:** [src/runtime/run-workflow.ts:67-70](../../../src/runtime/run-workflow.ts#L67-L70)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0001.md -->

#### run-workflow.nestedWorkflow <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
Calling `nestedWorkflow` can fail with the error `unsupported`.

<!-- predictable:inferred -->

<!-- predictable:subject=«run-workflow».nestedWorkflow -->

- **Code locations:** [src/runtime/run-workflow.ts:44-46](../../../src/runtime/run-workflow.ts#L44-L46)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0002.md -->

#### nondeterministic.lambda_48_43 <!-- predictable:group -->

##### REQ-0003 [implemented, stated-failure]
Calling `lambda_48_43` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=nondeterministic.lambda_48_43 -->

- **Code locations:** [src/runtime/run-workflow.ts:48-50](../../../src/runtime/run-workflow.ts#L48-L50)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0003.md -->

#### run-workflow.runWorkflow <!-- predictable:group -->

##### REQ-0004 [implemented, stated-failure]
When `runWorkflow` is called, if `the usage limit reached` then the call is rejected with the error "the subscription usage limit was reached: resume the run once it resets".

<!-- predictable:inferred -->

<!-- predictable:subject=«run-workflow».runWorkflow -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0004.md -->

#### agent.lambda_157_16 <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
When `lambda_157_16` is called, if `the isolation is not the undefined` then the call is rejected with the error "unsupported".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0005.md -->

##### REQ-0006 [implemented, stated-failure]
Calling `lambda_157_16` can fail with the error "budget exhausted: spent".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0006.md -->

##### REQ-0007 [implemented, stated-failure]
When `lambda_157_16` is called, if `the agent calls is greater than the max agents` then the call is rejected with the error "a run can launch at most".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0007.md -->

#### runWithTimeout.lambda_130_25 <!-- predictable:group -->

##### REQ-0008 [implemented, stated-failure]
When `lambda_130_25` is called, if `the usage limit reached` then the call is rejected with the error "BackendError".

<!-- predictable:inferred -->

<!-- predictable:subject=runWithTimeout.lambda_130_25 -->

- **Code locations:** [src/runtime/run-workflow.ts:130-146](../../../src/runtime/run-workflow.ts#L130-L146)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0008.md -->

#### concurrency.parallel <!-- predictable:group -->

##### REQ-0009 [implemented, stated-failure]
Calling `parallel` can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=concurrency.parallel -->

- **Code locations:** [src/runtime/run-workflow.ts:86-93](../../../src/runtime/run-workflow.ts#L86-L93)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0009.md -->

#### concurrency.pipeline <!-- predictable:group -->

##### REQ-0010 [implemented, stated-failure]
Calling `pipeline` can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=concurrency.pipeline -->

- **Code locations:** [src/runtime/run-workflow.ts:94-105](../../../src/runtime/run-workflow.ts#L94-L105)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/REQ-0010.md -->

### Analysis

#### run-workflow.runWorkflow <!-- predictable:group -->

##### ANL-0042 [implemented, stated-failure]
Calling `runWorkflow` can fail with the error "usage-limit" — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=usage-limit -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0042.md -->

##### ANL-0043 [implemented, stated-failure]
Calling `runWorkflow` can fail with the error `Error` — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il5.domain-guard -->

<!-- predictable:sibling-vcs=il6.domain-guard -->

<!-- predictable:throws=Error -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0043.md -->

##### ANL-0044 [implemented, verified]
`runDirectory` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il2.null-dereference -->

<!-- predictable:sibling-vcs=il7.null-dereference il8.null-dereference -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0044.md -->

#### agent.lambda_157_16 <!-- predictable:group -->

##### ANL-0045 [implemented, verified]
`agent.lambda_157_16` only works when `isolation` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il1.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0045.md -->

##### ANL-0046 [implemented, verified]
`agent.lambda_157_16` only works when `isolation` is not null or `fatalError` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il2.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0046.md -->

##### ANL-0047 [implemented, verified]
`lambda_157_16` fails with "Error". The analysis settled this one; its condition is longer than this line states, and is written out in full behind the code-location link below.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il3.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`agent.lambda_157_16` only works when it is not the case that (`isolation` is null and `fatalError` is null and `cached` is missing, empty, zero or false and the value of `remaining`(`budget`) is equal to 0). -->

- **Code locations:** [src/runtime/run-workflow.ts:157-213](../../../src/runtime/run-workflow.ts#L157-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0047.md -->

#### result.lambda_222_38 <!-- predictable:group -->

##### ANL-0049 [implemented, verified]
`result.lambda_222_38` only works when `fatalError` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=result.lambda_222_38 -->

<!-- predictable:vc=il1.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:222-224](../../../src/runtime/run-workflow.ts#L222-L224)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0049.md -->

#### runWithTimeout.lambda_130_25 <!-- predictable:group -->

##### ANL-0050 [implemented, verified]
`lambda` fails with "usage-limit" unless `usageLimitReached` is missing or falsy.

<!-- predictable:analysis -->

<!-- predictable:subject=runWithTimeout.lambda_130_25 -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=usage-limit -->

<!-- predictable:canonical=`runWithTimeout.lambda_130_25` only works when `usageLimitReached` is missing, empty, zero or false. -->

- **Code locations:** [src/runtime/run-workflow.ts:130-146](../../../src/runtime/run-workflow.ts#L130-L146)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/ANL-0050.md -->

### Behaviours

#### run-workflow.runWorkflow <!-- predictable:group -->

##### BEH-0006 [implemented, violated]
`0` or `""` is treated as missing. `options.model` is taken when present, then read as true or false. A present but falsy value fails the test, so the fallback is skipped. Safe to rely on when the chosen value is never 0 or empty when present.

<!-- predictable:behaviour -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=site.presence-choice-tested-for-truth.options-model.457629e2 -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/BEH-0006.md -->

##### BEH-0007 [implemented, violated]
`runInContext` can run attacker code. `runInContext` decides what to construct from the input itself. Input an attacker shaped can create types and run code while it is read. Safe to rely on when no input reaches a deserializer or evaluator that chooses what to construct or run.

<!-- predictable:behaviour -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=site.unsafe-deserialization.-.94b28b88 -->

- **Code locations:** [src/runtime/run-workflow.ts:108-227](../../../src/runtime/run-workflow.ts#L108-L227)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-010/BEH-0007.md -->
