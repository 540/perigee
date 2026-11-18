---
predictable: spec
---
## Specification Details
- **ID:** SPEC-039
- **Name:** tools/mutate-cases/mutate.ts

### Description
<!-- predictable:module-summary=Mutate is the module providing mutation testing utilities, defining the data shapes for mutated test rows, tables, values, statuses, and outcomes, and the mutate operation along with test-running logic to evaluate whether tests catch mutated cases. -->
**Areas:** Mutation Testing Tools

`mutate.ts` — Mutate. No requirements recorded yet.

### Declarations

`mutate` — Declares 6 functions:
- `mutant`(`value`, `column`, `rows`) — internal, no requirement inferred
- `exitCodeOf`(`_pattern`) — internal, no requirement inferred
- `testsReading`(`casesFile`) — internal, no requirement inferred
- `writeMutatedCopy`(`tables`, `cell`, `copy`) — internal, no requirement inferred
- `runTests`(`tests`, `original`, `copy`, `id`) — internal, no requirement inferred
- `flush`() — internal, no requirement inferred

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.
