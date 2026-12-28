---
predictable: spec
---
## Specification Details
- **ID:** SPEC-106
- **Name:** runtime/process-groups.ts

### Description
<!-- predictable:module-summary=Manages tracked OS process groups and their coordinated cleanup, recording start metadata and applying grace, poll, and kill-wait timing to stop processes. -->
**Areas:** Execution

`process-groups.ts` records the process groups a run starts and kills them when the run ends or is stopped. `recordProcessGroup(runDir, pgid)` appends `{ pgid, startedAt: null }` to `<runDir>/process-groups.jsonl` at once, then appends the line again with the start time `ps -o lstart=` reports, unless `ps` gives none or the run directory is gone. `readProcessGroups(runDir)` gives no group when the file is missing, skips blank and unparsable lines and lines whose `pgid` is not a positive integer, and gives one entry per `pgid`, keeping the last non-empty `startedAt` it read for it. `killProcessGroups(groups, options)` skips each group that is no longer alive or whose leader pid is alive with a start time different from the recorded one (a reused pid), sends SIGTERM to the rest, waits up to `graceMs` (default 5 s, polled every `pollMs`, default 100 ms) for them to die, then sends SIGKILL to the survivors and waits up to `killWaitMs` (default 1 s). `cleanupRunProcessGroups(runDir)` kills every group recorded in the run directory; the run (`executeRun` and `resumeRun`, through `drive` in `execute-run.ts`) calls it when the workflow ends or fails, so a resumed run also kills the groups recorded before the resume, and `perigee stop` calls it after `stopProcess`. `stopProcess(pid, options)` does nothing for a reused pid or a pid that no longer exists, sends SIGTERM, waits up to `graceMs` (default 12 s), then sends SIGKILL and waits up to `killWaitMs`. `pidAlive` and `groupAlive` treat a signal-0 probe that fails with `EPERM` as alive.

### Declarations

`process-groups` — Declares 13 functions:
- `errorCode`(`error`) — internal, no requirement inferred
- `pidAlive`(`pid`) — no requirement inferred
- `groupAlive`(`pgid`) — no requirement inferred
- `processStart`(`pid`) — no requirement inferred
- `recordProcessGroup`(`runDir`, `pgid`) — At line 65: A failure is caught and cannot be reported
- `readProcessGroups`(`runDir`) — no requirement inferred
- `signalProcessGroup`(`pgid`, `signal`) — no requirement inferred
- `killChildGroup`(`child`, `signal`) — At line 107: A failure is caught and cannot be reported
- `isReusedPid`(`pid`, `startedAt`) — internal, no requirement inferred
- `waitUntilGroupsDead`(`pgids`, `limitMs`, `pollMs`) — internal, no requirement inferred
- `killProcessGroups`(`groups`, `_pattern`) — no requirement inferred
- `cleanupRunProcessGroups`(`runDir`, `options`) — no requirement inferred
- `stopProcess`(`pid`, `_pattern`) — no requirement inferred

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Behaviours

#### process-groups.recordProcessGroup <!-- predictable:group -->

##### BEH-0006 [implemented, violated]
At line 65: A failure is caught and cannot be reported. The failure is caught and nothing is returned, so callers get the same value whether the work failed or succeeded. The work is silently lost. Safe to rely on when this function reports the failure to its caller, by an answer or by letting it out.

<!-- predictable:behaviour -->

<!-- predictable:subject=process-groups.recordProcessGroup -->

<!-- predictable:vc=site.failure-swallowed-without-saying-so.-.9b530df0 -->

- **Code locations:** [src/runtime/process-groups.ts:60-71](../../src/runtime/process-groups.ts#L60-L71)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-106/BEH-0006.md -->

#### process-groups.killChildGroup <!-- predictable:group -->

##### BEH-0007 [implemented, violated]
At line 107: A failure is caught and cannot be reported. The failure is caught and nothing is returned, so callers get the same value whether the work failed or succeeded. The work is silently lost. Safe to rely on when this function reports the failure to its caller, by an answer or by letting it out.

<!-- predictable:behaviour -->

<!-- predictable:subject=process-groups.killChildGroup -->

<!-- predictable:vc=site.failure-swallowed-without-saying-so.-.9b530df0 -->

- **Code locations:** [src/runtime/process-groups.ts:105-112](../../src/runtime/process-groups.ts#L105-L112)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-106/BEH-0007.md -->
