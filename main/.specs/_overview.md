---
predictable: overview
---
## Project overview

`src` is made of 10 areas — backends, cli, config, differential, exec, journal, loader, routes, runtime and testing — plus the project root, described area by area below. This run looked at `src` only — `tools` (4 source files) are in this repository and were not examined, so nothing below describes them. At run time it is built on `ajv` (imported by 3 of its modules) and `acorn` (1), as `package.json` lists them. Written by the run of 2026-12-30T11:39:31+00:00[UTC].

`main` — “Perigee runs Claude Code workflows (the `.mjs` scripts of the `Workflow` tool) outside a Claude Code session.” 49 modules. 22 carry an inferred requirement, 54 requirements: 21 violated, 33 verified. 106 stated failures. Here `verified` means the operation performs that check in its own code, read from the code — nothing in this run was proved as a theorem.

Needs attention: 4 findings (2 distinct problems — each counted where it happens and again at the caller that reaches it) reachable from current code produced no requirement, in `run-workflow.ts` (2). Also 21 violated requirements, 10 in `backends`. The analysis produced 115 obligations in all: 4 reachable from current code, 71 not known to be reached by any caller, 4 at entry points nothing in the project calls, 26 the operations state and check as requirements and 10 the deciders each state a trigger for. The requirements and the observed behaviours are on the specification pages themselves, and Needs attention below lists one finding per class of defect, so a class with several findings gets one row and the rest are on the pages below.

`obligation` — one thing this run had to settle about one operation, most often that a particular failure cannot be reached. The 85 above are counted in these, and an obligation is not a finding: one the run could not settle reaches a page only when it can be stated as something a caller could act on.
`class of defect` — the family a row stands for, not one occurrence. A class can hold several distinct checks, so one row can stand for several findings. The module list further down gives each file's own counts.
`decider` — a rule that recognises one named class of defect by reading the code directly, rather than by following values along a path to ask whether a failure is possible. The two never claim the same class, which is why the observed behaviours are counted apart from the requirements.

### Needs attention

Each of these is stated in full on its own page. They are ordered by how much of the system each CLASS of defect takes with it when it happens. Within one class the order is not a ranking — this run recorded the same reading priority for all of them. That order is this page's own, from a fixed table of defect classes: the run itself recorded the same severity for every finding, so the ordering here is ours and not a measurement, and which of them matters most in your code is your judgement rather than one this analysis made. Whether a caller can reach any of them is undecided too — nothing in this run settled that.
- [`runInContext` can run attacker code](runtime/run-workflow.ts.spec.md)
- [Caller-chosen text reaches a shell command](exec/exec-backend.ts.spec.md)
- [A failure is answered as an empty result](backends/claude-cli/claude-cli-backend.ts.spec.md)
- [`JSON.parse(…)` is assumed to be an object](differential/differential.ts.spec.md) — also on [main.ts](cli/main.ts.spec.md)
- [A timer delay is unbounded](backends/opencode-cli/opencode-cli-backend.ts.spec.md)
- [`strictSchema` can recurse forever along `items`](backends/codex-cli/strict-schema.ts.spec.md)
- [`metadata` is assumed to be an object](cli/runs.ts.spec.md)

### How these numbers reconcile

96 of the stated failures on those pages come from the deterministic inference rather than from this analysis, so they are counted in the module census at the top of this page and not in the obligation total above. The rest name a throw and the condition that reaches it, and no caller this analysis can see is known to meet that condition — so they are counted here rather than stated as something a caller must do. 10 of those 71 are on their own pages as failures the operation can raise, each naming the function that performs the check; the other 61 are among the findings in Predictable Code (the Control Center, or your editor).

22 of 49 modules produced an inferred requirement. The other 27 produced none — that is not evidence they are correct. Here, a module is a translated source file with at least one declaration; test files are not counted. This analysis looked at 390 functions: 55 carry an obligation it could not discharge, 328 came back clean, and 7 it began and did not finish. 32 of those 55 do not reach a page: an obligation this analysis cannot state in a way a reader could act on is counted here and withheld there. 305 of the 328 had no recorded obligation, so nothing was established about those. Here `clean` means this analysis refuted nothing, never that nothing is wrong. 6 of those are the subject of an observed behaviour on the pages below, which a different engine decided. No requirement was proved in this run: `verified` means the operation performs the check in its own code, read from that code, and nothing here was discharged as a theorem.

### project root

0 of 5 modules carry an inferred requirement.

### `backends`

Its modules are grouped in 4 parts: `claude-cli` (2), `codex-cli` (2), `antigravity-cli` (1) and `opencode-cli` (1), plus 4 directly in `backends`.

Modules: Agent-definition · Antigravity-cli-backend · Backend · Agent-flags and 6 more

8 of 10 modules carry an inferred requirement, 24 requirements: 10 violated, 14 verified. 38 stated failures. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `agent-definition.ts` — Provides `agentInstructions` and `agentsWithStructuredOutput`. 1 requirement: 1 violated.
- `antigravity-cli-backend.ts` — Provides `AntigravityCliBackend.run`, `buildArgs`, `promptOf`, `inputLine` and 3 more. Requires for `constructor`: `settings` is not null [violated]; for `run`: `startError` is not null [verified]; `result` is not null [verified]; `agyError` is not null [verified]. `promptOf` can be rejected with the error "BackendError" when `the instructions equals the undefined`; `run` can be rejected with the error "BackendError" — it delegates to `promptOf`, which enforces that precondition; `promptOf` can fail with the error `error`.
- `backend.ts` — Provides `Backend.run`, `addTokens`, `countToolCalls`, `startFailureReason` and 1 more. Requires for `constructor`: `details` is not null [verified].
- `claude-cli-backend.ts` — Provides `ClaudeCliBackend.run`. Requires for `constructor`: `settings` is not null [violated]; for `run`: `modeError` is not null [violated]; `startError` is not null [verified]; `events` is not null [verified] and 3 more rules. 8 requirements: 3 violated, 5 verified.
- `codex-cli-backend.ts` — Provides `CodexCliBackend.run`, `CodexCliBackend.#format`, `CodexCliBackend.#read`, `CodexCliBackend.#unclassified` and 4 more. Requires for `constructor`: `settings` is not null [violated]; for `run`: the `code` of `exit` is equal to 0 and the `errors` of `work` is missing or falsy and the `message` of `work` is not null [verified] and 8 more rules. `run` can fail with the error "#unclassified"; `run` and `«#format»` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition; `run` and `«#format»` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition; `run` can be rejected with the error "BackendError" — it delegates to `«#format»`, which enforces that precondition; `run`, `«#format»`, `formatArgs`, `sessionArgs` and `workArgs` can be rejected with the error "BackendError" — it delegates to `developerInstructions`, which enforces that precondition; `«#format»` and `«#read»` can fail with the error `BackendError`; `«#read»` can be rejected with the error "#unclassified" when `the events equals null`; `developerInstructions` can be rejected with the error "BackendError" when `the instructions equals the undefined`. 3 requirements: 1 violated, 2 verified. 15 stated failures.
- `fake-backend.ts` — Provides `FakeBackend.maxInFlight` and `FakeBackend.run`. Requires for `constructor`: `_pattern` is not null [verified].
- `opencode-cli-backend.ts` — Provides `OpencodeCliBackend.run`, `OpencodeCliBackend.#run`, `OpencodeCliBackend.#turn`, `OpencodeCliBackend.#read` and 6 more. Requires for `constructor`: `settings` is not null [violated] and 11 more rules. `«#read»` can be rejected with the error "#unclassified" when `the events equals null OR the error is not null OR the code of the exit is not 0`; `«#read»`, `«#run»` and `«#turn»` can fail with the error `BackendError`; `«#read»` can be rejected with the error "RateLimited" when `the error is not null AND the status equals 429`; `«#run»` and `run` can be rejected with the error "BackendError" — it delegates to `«#turn»`, which enforces that precondition; `«#run»`, `«#turn»` and `run` can be rejected with the error "#unclassified" — it delegates to `«#read»`, which enforces that precondition; `«#run»`, `«#turn»` and `run` can be rejected with the error "BackendError" — it delegates to `«#read»`, which enforces that precondition; `«#run»`, `«#turn»` and `run` can be rejected with the error "RateLimited" — it delegates to `«#read»`, which enforces that precondition; `addedInstructions` can be rejected with the error "BackendError" when `the definition equals the undefined`; `run` can be rejected with the error "BackendError" — it delegates to `addedInstructions`, which enforces that precondition; `run` can be rejected with the error "BackendError" — it delegates to `«#run»`, which enforces that precondition; `addedInstructions` can fail with the error `error`. 4 requirements: 2 violated, 2 verified. 20 stated failures. `«#read»` has 6 failure conditions and 3 of them are stated on its page — the rest are in the findings in Predictable Code (the Control Center, or your editor).
- `strict-schema.ts` — Provides `strictSchema` and `withoutAddedNulls`. 2 requirements: 2 violated.

### `cli`

Its modules are grouped in 1 part: `__cases__` (2), plus 4 directly in `cli`.

Modules: Run-output · Run-states · List · Main and 2 more

3 of 6 modules carry an inferred requirement, 4 requirements: 3 violated, 1 verified. 21 stated failures. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `main.ts` — Provides `resume`. `beforeStart` can fail with the error `StartFailure`; `main` can fail with the error "usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]"; `main`, `__moduleInit__`, `resume` and `run` can be rejected with the error "StartFailure" — it delegates to `beforeStart`, which enforces that precondition; `main`, `__moduleInit__`, `detach`, `resume` and `run` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition; `parseBudget` can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" when `the match equals null`; `parsePermissionMode` can fail with the error "--permission-mode expects one of"; `parsePositive` can fail with the error "--"; `parseSettingSources` can fail with the error "--setting-sources expects a comma-separated list of"; `waitForStart` can fail with the error `run`; `__moduleInit__` can be rejected with the error "usage: perigee --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--language LANGUAGE] [--dangerously-skip-permissions] [--routes FILE]" — it delegates to `main`, which enforces that precondition; `config` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition; `config` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition; `config` can be rejected with the error "--setting-sources expects a comma-separated list of" — it delegates to `parseSettingSources`, which enforces that precondition. 1 requirement: 1 violated. 20 stated failures.
- `runs.ts` — Provides `runState`, `inspectRun` and `listRuns`. Requires for `inspectRun`: `end` is not null [verified]. 2 requirements: 1 violated, 1 verified.
- `watch.ts` — Provides `renderLine`, `renderTree` and `watchRun`. Requires for `watchRun`: `existsSync`(the value of `join`(`runDir`, "journal.jsonl")) returns true [violated]. `watchRun` can fail with the error "unknown run:".

### `config`

Its modules are grouped in 1 part: `__cases__` (1), plus 1 directly in `config`.

Modules: Config and 1 more

1 of 2 modules carries an inferred requirement, 4 requirements: 1 violated, 3 verified. 1 stated failure. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `config.ts` — Provides `loadConfig` and `configuredRunOptions`. Requires for `configuredRunOptions`: `routes` is not null [verified]; for `loadConfig`: `validate`(`file`) returns true [verified] and 2 more rules. `loadConfig` can fail with the error "invalid config". 4 requirements: 1 violated, 3 verified. 1 stated failure.

### `differential`

Modules: Compare · Differential

2 modules, 3 requirements: 1 violated, 2 verified. 4 stated failures.

- `compare.ts` — Provides `observeClaudeCode`, `observePerigee`, `compare`, `formatTable` and 1 more. Requires for `locateClaudeCodeRun`: the `length` of `calls` is not equal to 0 [verified]; the `length` of `calls` is equal to 0 or `runId` is not null [verified]. `locateClaudeCodeRun` can be rejected with the error "the orchestrator of claude -p did not call the Workflow tool; it answered:" when `the length of the calls equals 0`; `locateClaudeCodeRun` can be rejected with the error "the Workflow tool did not start the run:" when `the run id equals the undefined`; `locateClaudeCodeRun` can fail with the error "the orchestrator of claude -p did not resume"; `locateClaudeCodeRun` can fail with the error `Error` — one of 3 ways `locateClaudeCodeRun` can raise this error, each with its own row.
- `differential.ts` — 1 requirement: 1 violated.

### `exec`

Modules: Exec-backend · Shell-block

1 of 2 modules carries an inferred requirement, 4 requirements: 1 violated, 3 verified. 3 stated failures. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `exec-backend.ts` — Provides `ExecBackend.run` and `ExecBackend.#structured`. Requires for `run`: `block` is not null [verified]; `block` is null or the `overflow` of `exit` is missing or falsy [verified] and 1 more rule. `run` can be rejected with the error "BackendError" when `the block equals the undefined OR the overflow of the exit OR the code of the exit is not 0`; `run` can be rejected with the error "BackendError" — it delegates to `«#structured»`, which enforces that precondition; `«#structured»` can be rejected with the error "BackendError" when `the problem is not the undefined`. 4 requirements: 1 violated, 3 verified. 3 stated failures. `«#structured»` has 2 failure conditions and 1 of them is stated on its page — the rest are in the findings in Predictable Code (the Control Center, or your editor).

### `journal`

Its modules are grouped in 1 part: `__cases__` (2), plus 1 directly in `journal`.

0 of 3 modules carry an inferred requirement.

### `loader`

Its modules are grouped in 1 part: `__cases__` (2), plus 2 directly in `loader`.

Modules: Load-errors · Resolution · Load-workflow · Resolve-workflow

2 of 4 modules carry an inferred requirement, 4 requirements: 2 violated, 2 verified. 18 stated failures. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `load-workflow.ts` — Provides `validateMeta`, `parseWorkflow`, `loadWorkflow` and `literalValue.lambda`. `literalValue`, `lambda_22_31`, `lambda_28_28` and `validateMeta` can fail with the error `Error`; `lambda_22_31`, `lambda_28_28`, `parseWorkflow` and `loadWorkflow` can be rejected with the error "Error" — it delegates to `literalValue`, which enforces that precondition; `parseProgram` can fail with the error `SyntaxError`; `parseWorkflow` can be rejected with the error "Error" when `the init equals null`; `parseWorkflow` and `loadWorkflow` can be rejected with the error "SyntaxError" — it delegates to `parseProgram`, which enforces that precondition; `parseWorkflow` and `loadWorkflow` can be rejected with the error "Error" — it delegates to `validateMeta`, which enforces that precondition; `loadWorkflow` can be rejected with the error "Error" — it delegates to `parseWorkflow`, which enforces that precondition; `lambda_22_31` can fail with "Error" unless it is not the case that (it is not the case that (`element` is null or the `type` of `element` is equal to "SpreadElement") and the `type` of `element` is not equal to "Literal") — checked in `load-workflow.literalValue`. 2 requirements: 2 violated. 15 stated failures. `literalValue` has 6 failure conditions and 1 of them is stated on its page and `validateMeta` has 3 failure conditions and 1 of them is stated on its page — the rest are in the findings in Predictable Code (the Control Center, or your editor).
- `resolve-workflow.ts` — Provides `claudeConfigDir`, `installedPlugins`, `findWorkflows` and `resolveWorkflow`. `resolveWorkflow` can be rejected with the error "workflow not found:" when `the length of the candidates equals 0`; `resolveWorkflow` can be rejected with the error "ambiguous workflow" when `the length of the candidates is greater than 1`; `resolveWorkflow` can fail with the error `Error`. 2 requirements: 2 verified. 3 stated failures.

### `routes`

Modules: Routes

- `routes.ts` — Provides `routesPath`, `loadRoutes`, `workflowRouter` and `workflowRouter.route`. Requires for `loadRoutes`: `path` is null or `validate`(`file`) returns true [verified] and 1 more rule. `loadRoutes` and `parse` can fail with the error "invalid routes"; `loadRoutes` can be rejected with the error "routes file not found:" — it delegates to `routesPath`, which enforces that precondition; `loadRoutes` can be rejected with the error "invalid routes" — it delegates to `parse`, which enforces that precondition; `routesPath` can fail with the error "routes file not found:". 1 requirement: 1 verified. 5 stated failures.

### `runtime`

Its modules are grouped in 1 part: `__cases__` (3), plus 5 directly in `runtime`.

Modules: Budget · Concurrency · Failure-policy · Execute-run and 4 more

3 of 8 modules carry an inferred requirement, 9 requirements: 3 violated, 6 verified. 16 stated failures. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `process-groups.ts` — Provides `pidAlive`, `groupAlive`, `processStart`, `recordProcessGroup` and 6 more. 2 requirements: 2 violated.
- `route-agent.ts` — Provides `routeAgent`. `routeAgent` can fail with the error "routes: backend"; `routeAgent` can fail with the error `Error`. 1 requirement: 1 verified. 2 stated failures.
- `run-workflow.ts` — Provides `runWorkflow`, `nondeterministic.lambda`, `sandboxClock.construct`, `concurrency.parallel` and 1 more. Requires for `lambda_225_15`: `isolation` is null [verified]; `isolation` is not null or `fatalError` is null [verified]; for `lambda_340_40`: the `size` of `running` is greater than 0 or `fatalError` is null [verified] and 3 more rules. `checkItems` can be rejected with the error "Error" when `the count is greater than 4096`; `nestedWorkflow` can fail with the error `unsupported`; `lambda_104_43` can fail with the error `Error`; `runWorkflow` can be rejected with the error "RunError" when `the usage limit reached`; `lambda_225_15` can be rejected with the error "unsupported" when `the isolation is not the undefined`; `lambda_225_15` can be rejected with the error "RunError" when `the agent calls is greater than the max agents`; `lambda_197_25` can be rejected with the error "BackendError" when `the usage limit reached`; `parallel` and `pipeline` can be rejected with the error "Error" — it delegates to `checkItems`, which enforces that precondition; `runWorkflow` can fail with the error "usage-limit" — one of 10 conditions under which `runWorkflow` fails, and 7 of them are stated here; `runWorkflow` can fail with the error "budget-exhausted" — one of 10 conditions under which `runWorkflow` fails, and 7 of them are stated here; `runWorkflow` can fail with the error "agent-limit" — one of 10 conditions under which `runWorkflow` fails, and 7 of them are stated here; `lambda_225_15` can fail with the error "budget-exhausted"; `lambda_225_15` can fail with the error "agent-limit". 6 requirements: 1 violated, 5 verified. 14 stated failures. `runWorkflow` has 10 failure conditions and 7 of them are stated on its page — the rest are in the findings in Predictable Code (the Control Center, or your editor).

### `testing`

Modules: Fake-agy · Fake-claude · Fake-codex · Fake-opencode and 2 more

1 of 6 modules carries an inferred requirement, 1 requirement: 1 verified. Not every row below repeats its requirement as a count, so the tallies there add up to fewer than this.

- `fake-codex.ts` — Provides `codexTurn` and `fakeCodex`. 1 requirement: 1 verified.

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

**verified** — the operation checks this and refuses when it fails.
**violated** — the analysis found a case where the condition fails.

`falsy` is JavaScript's word for a value that counts as false in a condition: `false`, `0`, an empty string, `null`, `undefined` or `NaN`.

**stated failure** — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
