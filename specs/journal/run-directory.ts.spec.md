---
predictable: spec
---
## Specification Details
- **ID:** SPEC-078
- **Name:** journal/run-directory.ts

### Description
<!-- predictable:module-summary=Defines the run-directory module that establishes an on-disk folder layout for a single workflow run and the journal event shapes used to record its activity. -->
**Areas:** Run Directory

run-directory.ts keeps the on-disk directory of one workflow run and its journal. makeRunId(workflow, date) returns the workflow name, the date as YYYYMMDD and the time as HHMM in local time (zero-padded), and four random hexadecimal characters, joined by hyphens. readJournal(path) reads a journal file and parses each line that ends in a newline as one JSON event; a last line with no newline after it is left out. The RunDirectory constructor takes the run's path and the sequence number to go on from (0 by default) and creates the path with an agents folder inside it. RunDirectory.reopen(path) truncates journal.jsonl after its last newline, dropping a half-written last line, reads the events left and returns them with a RunDirectory that goes on numbering after the last event's seq. append(event) adds one to the sequence number and writes the event as one JSON line to journal.jsonl with seq and at (the current time as an ISO string) before the event's own fields. transcriptPath(agentId) is agents/<agentId>.jsonl inside the run directory. unclassifiedPath(label) is unclassified/<label>.jsonl inside the run directory while that file name fits in 255 bytes; for a longer label the file name is the longest start of the label that fits, a hyphen, the first 16 hexadecimal characters of the label's SHA-256 and .jsonl, so the name is at most 255 bytes, never splits a character, and two long labels that share a start get different files. writeFile(name, content) writes content to that file in the run directory. writeJson(name, value) writes the value as JSON indented by two spaces with a final newline to <name>.tmp and renames it onto name, so a reader never sees a half-written file.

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
