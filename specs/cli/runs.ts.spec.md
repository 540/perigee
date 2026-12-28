---
predictable: spec
---
## Specification Details
- **ID:** SPEC-064
- **Name:** cli/runs.ts

### Description
<!-- predictable:module-summary=Documents the Runs module, which models individual workflow run records and facts, exposing inspection utilities used by the CLI and watch logic to check run state such as pid liveness and journal closure. -->
**Areas:** Run Directory, Run Watching, Run Listing

`runs.ts` tells the state of a run and lists the runs. `runState(facts)` gives the `status` of the `run-end` event when the journal is closed by one, else `running` when the pid of the run is alive and `orphaned` when it is not. `inspectRun(runDir)` reads `run.json` and `journal.jsonl` of the run directory, probes the recorded `pid` with `pidAlive` (re-exported from `process-groups.ts`), and gives the metadata, the events and that state; the journal is closed when its last event is `run-end`. `listRuns(stateDir)` inspects every directory under `<stateDir>/runs` that has a `journal.jsonl`, sorts them by `startedAt`, oldest first, and writes to stdout a table with the header `RUN WORKFLOW REPO STATE STARTED`, one row per run with its `runId`, workflow, repo, state and start date, columns padded to their widest cell and separated by two spaces, trailing spaces trimmed. With no runs directory it writes only the header.

### Declarations

`runs` — Declares 5 functions:
- `runState`(`_pattern`) — no requirement inferred
- `pidAlive`(`pid`) — no requirement inferred
- `inspectRun`(`runDir`) — requires `end` is not null [verified]; `metadata` is assumed to be an object
- `table`(`rows`) — internal, no requirement inferred
- `listRuns`(`stateDir`) — no requirement inferred

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, violated]` — the analysis found a case where the condition fails.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Analysis

#### runs.inspectRun <!-- predictable:group -->

##### ANL-0053 [implemented, verified]
`runs.inspectRun` only works when `end` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=runs.inspectRun -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/cli/runs.ts:15-26](../../src/cli/runs.ts#L15-L26)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-064/ANL-0053.md -->

### Behaviours

#### runs.inspectRun <!-- predictable:group -->

##### BEH-0003 [implemented, violated]
`metadata` is assumed to be an object. The parsed text could be `null`, a list or a number. The request then fails instead of being rejected. Safe to rely on when the parse result's shape is checked before it is used as an object, or the failure is handled.

<!-- predictable:behaviour -->

<!-- predictable:subject=runs.inspectRun -->

<!-- predictable:vc=site.payload-shape-assumed.metadata.b6a66cd3 -->

- **Code locations:** [src/cli/runs.ts:15-26](../../src/cli/runs.ts#L15-L26)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-064/BEH-0003.md -->
