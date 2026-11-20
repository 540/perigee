---
predictable: spec
---
## Specification Details
- **ID:** SPEC-078
- **Name:** journal/run-directory.ts

### Description
<!-- predictable:module-summary=Defines the run-directory module that establishes an on-disk folder layout for a single workflow run and the journal event shapes used to record its activity. -->
**Areas:** Run Directory

`run-directory.ts` — Run-directory. No requirements recorded yet.

### Declarations

`RunDirectory` — Declares 7 operations:
- `constructor`(`path`, `seq`) — no requirement inferred
- `reopen`(`path`) — no requirement inferred
- `append`(`event`) — no requirement inferred
- `transcriptPath`(`agentId`) — no requirement inferred
- `unclassifiedPath`(`label`) — no requirement inferred
- `writeFile`(`name`, `content`) — no requirement inferred
- `writeJson`(`name`, `value`) — no requirement inferred

`run-directory` — Declares 3 functions: `pad`(`value`) (internal), `makeRunId`(`workflow`, `date`) and `readJournal`(`path`).

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.
