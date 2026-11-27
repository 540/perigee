---
predictable: spec
---
## Specification Details
- **ID:** SPEC-106
- **Name:** runtime/process-groups.ts

### Description
<!-- predictable:module-summary=Manages tracked OS process groups and their coordinated cleanup, recording start metadata and applying grace, poll, and kill-wait timing to stop processes. -->
**Areas:** Execution

`process-groups.ts` — Process-groups. Observed: “At line 65: A failure is caught and cannot be reported.” 2 requirements: 2 violated.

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
