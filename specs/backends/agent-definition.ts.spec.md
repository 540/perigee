---
predictable: spec
---
## Specification Details
- **ID:** SPEC-069
- **Name:** backends/agent-definition.ts

### Description
<!-- predictable:module-summary=Defines the schema and types for describing an agent's role, instructions, and permissions within a workflow run, used by the various CLI backends to construct their respective agent invocations. -->
**Areas:** Agent Definitions

`agent-definition.ts` — Agent-definition. No requirements recorded yet.

### Declarations

`agent-definition` — Declares 6 functions:
- `agentFiles`(`agentType`, `cwd`) — internal, no requirement inferred
- `parseFrontmatter`(`lines`) — internal, no requirement inferred
- `parseAgent`(`text`) — internal, no requirement inferred
- `readAgent`(`agentType`, `cwd`) — internal, no requirement inferred
- `agentInstructions`(`agentType`, `cwd`) — no requirement inferred
- `agentsWithStructuredOutput`(`agentType`, `cwd`) — no requirement inferred

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.
