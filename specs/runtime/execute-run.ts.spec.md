---
predictable: spec
---
## Specification Details
- **ID:** SPEC-084
- **Name:** runtime/execute-run.ts

### Description
<!-- predictable:module-summary=Execute-run implements the top-level driver that runs a workflow execution to completion (or resumes one), coordinating the run's lifecycle across the project's other subsystems. -->
**Areas:** Execution

`execute-run.ts` — Execute-run. No requirements recorded yet.

### Declarations

`execute-run` — Declares 10 functions:
- `scriptHash`(`workflow`) — internal, no requirement inferred
- `gitSha`(`cwd`) — internal, no requirement inferred
- `readMetadata`(`runDir`) — internal, no requirement inferred
- `headMoved`(`previous`) — internal, no requirement inferred
- `runRepo`(`stateDir`, `runId`) — no requirement inferred
- `headMovedWarning`(`stateDir`, `runId`) — no requirement inferred
- `executeRun`(`workflow`, `_pattern`) — no requirement inferred
- `drive`(`runDirectory`, `metadata`, `workflow`, `startEvent`, `options`) — internal, no requirement inferred
- `cachedOutputs`(`events`) — internal, no requirement inferred
- `resumeRun`(`runId`, `_pattern`) — no requirement inferred

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.
