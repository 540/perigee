---
predictable: spec
---
## Specification Details
- **ID:** SPEC-062
- **Name:** runtime/run-workflow.ts

### Description
<!-- predictable:module-summary=Documented the Run-workflow module, the core engine that executes a loaded workflow by driving agents through stages with concurrency control, retry handling, and state tracking. -->
**Areas:** Execution, Concurrency and Budget, Failure Handling

Each `agent()` call is routed before it runs. `workflowRouter` (`src/routes/routes.ts`) gives the last rule of `RunOptions.routes` that matches the call, from the `*` section and then the section of `meta.name`; `routeAgent` (`src/runtime/route-agent.ts`) is the single place that turns that rule into a backend and a model. A rule with `backend` sends the call to that entry of `RunOptions.backends` (the configured backends `claude-cli`, `codex-cli`, `opencode-cli` and `antigravity-cli`); a rule with no `backend`, or no rule, keeps the default backend (`RunOptions.backend`). A rule with `exec: true` sends the call to an `ExecBackend` (`src/exec/exec-backend.ts`) named `exec` with no model, which runs the sh block of the prompt and starts no model; its failures take the same path as the failures of any backend (`agent-end` with `reason` and `error`, `agent()` gives `null`). An exec agent is not stopped by a spent budget, because it uses no tokens. The model is the model of the rule, else the call model, else the default model of the resolved backend. With no `routes`, every agent runs as before. Every failed `agent-end` carries the `BackendError` message in `error`. `agent-start` and `agent-end` record the name of the resolved backend in `backend`. Between them, the journal records a `command-start` and a `command-end` (`agentId`, `commandId`) for each command that the agent waits for, as its backend reports them through `AgentRequest.onCommand`: claude writes nothing to its transcript while it waits for one, so its silence is not a hung agent. `claude-cli` reports a command in the foreground, and a command in the background once the turn of the agent has ended and no subagent of it is open, because `claude -p` waits for its background tasks before it exits. `claude-cli` reports them from the `task_started` of a `local_bash` that is not backgrounded and its `task_notification`; a subagent or a workflow it delegates to is not a command. `antigravity-cli` reports each `run_command` step of `agy`, from its `ACTIVE` `step_update` to its `DONE` or `ERROR` one. The other backends do not report commands. Each backend has its own concurrency limit (its `maxConcurrency`), and `maxConcurrency` of the run limits the agents of all backends together. A backend whose `maxConcurrency` is not finite, as `exec`, takes no backend slot, only a slot of the run. An agent takes the slot of its backend first and a slot of the run second, so an agent that waits for a busy backend does not keep an idle backend from work. The resume cache key hashes the resolved backend name and the resolved model with the prompt and the options, so a change of route or of model, and the addition or the removal of an exec rule, runs the agent again. When the script ends, also when it fails, the journal records one `unmatched-route` event (`section`, `index`, `match`) for each applicable rule that matched no agent, before `run-end`, and calls `RunOptions.warn` with `route <section>[<index>] <match as JSON> matched no agent`. Every failed `agent-end` also carries `failureReason`, the closed reason of `BackendError.details` (and `retryAt` when the backend knows when a retry can succeed), and the run keeps each failed agent as an `AgentFailure` (`agentId`, `label`, `phase`, `reason`, `retryAt`). When the script ends, `RunOptions.onEnd` gets those `agentFailures` and, when the run fails, its `failure`: the failure of the agent whose `spawn-failed` aborted the run, else the first agent that hit the usage limit, else the `RunError` reason of the error (`budget-exhausted`, `agent-limit`, `usage-limit`), else `workflow-error`.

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

- **Code locations:** [src/runtime/run-workflow.ts:69-72](../../src/runtime/run-workflow.ts#L69-L72)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0001.md -->

#### run-workflow.nestedWorkflow <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
Calling `nestedWorkflow` can fail with the error `unsupported`.

<!-- predictable:inferred -->

<!-- predictable:subject=«run-workflow».nestedWorkflow -->

- **Code locations:** [src/runtime/run-workflow.ts:46-48](../../src/runtime/run-workflow.ts#L46-L48)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0002.md -->

#### nondeterministic.lambda_48_43 <!-- predictable:group -->

##### REQ-0003 [implemented, stated-failure]
Calling `lambda_48_43` can fail with the error `Error`.

<!-- predictable:inferred -->

<!-- predictable:subject=nondeterministic.lambda_48_43 -->

- **Code locations:** [src/runtime/run-workflow.ts:50-52](../../src/runtime/run-workflow.ts#L50-L52)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0003.md -->

#### run-workflow.runWorkflow <!-- predictable:group -->

##### REQ-0004 [implemented, stated-failure]
When `runWorkflow` is called, if `the usage limit reached` then the call is rejected with the error "the subscription usage limit was reached: resume the run once it resets".

<!-- predictable:inferred -->

<!-- predictable:subject=«run-workflow».runWorkflow -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0004.md -->

#### agent.lambda_157_16 <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
When `lambda_157_16` is called, if `the isolation is not the undefined` then the call is rejected with the error "unsupported".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0005.md -->

##### REQ-0006 [implemented, stated-failure]
Calling `lambda_157_16` can fail with the error "budget exhausted: spent".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0006.md -->

##### REQ-0007 [implemented, stated-failure]
When `lambda_157_16` is called, if `the agent calls is greater than the max agents` then the call is rejected with the error "a run can launch at most".

<!-- predictable:inferred -->

<!-- predictable:subject=agent.lambda_157_16 -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0007.md -->

#### runWithTimeout.lambda_130_25 <!-- predictable:group -->

##### REQ-0008 [implemented, stated-failure]
When `lambda_130_25` is called, if `the usage limit reached` then the call is rejected with the error "BackendError".

<!-- predictable:inferred -->

<!-- predictable:subject=runWithTimeout.lambda_130_25 -->

- **Code locations:** [src/runtime/run-workflow.ts:138-154](../../src/runtime/run-workflow.ts#L138-L154)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0008.md -->

#### concurrency.parallel <!-- predictable:group -->

##### REQ-0009 [implemented, stated-failure]
Calling `parallel` can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=concurrency.parallel -->

- **Code locations:** [src/runtime/run-workflow.ts:88-95](../../src/runtime/run-workflow.ts#L88-L95)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0009.md -->

#### concurrency.pipeline <!-- predictable:group -->

##### REQ-0010 [implemented, stated-failure]
Calling `pipeline` can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=concurrency.pipeline -->

- **Code locations:** [src/runtime/run-workflow.ts:96-107](../../src/runtime/run-workflow.ts#L96-L107)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/REQ-0010.md -->

### Analysis

#### run-workflow.runWorkflow <!-- predictable:group -->

##### ANL-0065 [implemented, stated-failure]
Calling `runWorkflow` can fail with the error "usage-limit" — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=usage-limit -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0065.md -->

##### ANL-0066 [implemented, stated-failure]
Calling `runWorkflow` can fail with the error `Error` — one of 9 conditions under which `runWorkflow` fails, and 7 of them are stated here.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il5.domain-guard -->

<!-- predictable:sibling-vcs=il6.domain-guard -->

<!-- predictable:throws=Error -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0066.md -->

##### ANL-0067 [implemented, verified]
`runDirectory` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=il2.null-dereference -->

<!-- predictable:sibling-vcs=il7.null-dereference il8.null-dereference -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0067.md -->

#### agent.lambda_157_16 <!-- predictable:group -->

##### ANL-0068 [implemented, verified]
`agent.lambda_157_16` only works when `isolation` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il1.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0068.md -->

##### ANL-0069 [implemented, verified]
`agent.lambda_157_16` only works when `isolation` is not null or `fatalError` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il2.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0069.md -->

##### ANL-0070 [implemented, verified]
`lambda_157_16` fails with "Error". The analysis settled this one; its condition is longer than this line states, and is written out in full behind the code-location link below.

<!-- predictable:analysis -->

<!-- predictable:subject=agent.lambda_157_16 -->

<!-- predictable:vc=il3.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`agent.lambda_157_16` only works when it is not the case that (`isolation` is null and `fatalError` is null and `cached` is missing, empty, zero or false and the value of `remaining`(`budget`) is equal to 0). -->

- **Code locations:** [src/runtime/run-workflow.ts:168-232](../../src/runtime/run-workflow.ts#L168-L232)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0070.md -->

#### result.lambda_222_38 <!-- predictable:group -->

##### ANL-0072 [implemented, verified]
`result.lambda_222_38` only works when `fatalError` is null.

<!-- predictable:analysis -->

<!-- predictable:subject=result.lambda_222_38 -->

<!-- predictable:vc=il1.domain-guard -->

- **Code locations:** [src/runtime/run-workflow.ts:241-243](../../src/runtime/run-workflow.ts#L241-L243)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0072.md -->

#### runWithTimeout.lambda_130_25 <!-- predictable:group -->

##### ANL-0073 [implemented, verified]
`lambda` fails with "usage-limit" unless `usageLimitReached` is missing or falsy.

<!-- predictable:analysis -->

<!-- predictable:subject=runWithTimeout.lambda_130_25 -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=usage-limit -->

<!-- predictable:canonical=`runWithTimeout.lambda_130_25` only works when `usageLimitReached` is missing, empty, zero or false. -->

- **Code locations:** [src/runtime/run-workflow.ts:138-154](../../src/runtime/run-workflow.ts#L138-L154)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/ANL-0073.md -->

### Behaviours

#### run-workflow.runWorkflow <!-- predictable:group -->

##### BEH-0006 [implemented, violated]
`0` or `""` is treated as missing. `options.model` is taken when present, then read as true or false. A present but falsy value fails the test, so the fallback is skipped. Safe to rely on when the chosen value is never 0 or empty when present.

<!-- predictable:behaviour -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=site.presence-choice-tested-for-truth.options-model.457629e2 -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/BEH-0006.md -->

##### BEH-0007 [implemented, violated]
`runInContext` can run attacker code. `runInContext` decides what to construct from the input itself. Input an attacker shaped can create types and run code while it is read. Safe to rely on when no input reaches a deserializer or evaluator that chooses what to construct or run.

<!-- predictable:behaviour -->

<!-- predictable:subject=run-workflow.runWorkflow -->

<!-- predictable:vc=site.unsafe-deserialization.-.94b28b88 -->

- **Code locations:** [src/runtime/run-workflow.ts:110-246](../../src/runtime/run-workflow.ts#L110-L246)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-062/BEH-0007.md -->
