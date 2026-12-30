---
predictable: spec
---
## Specification Details
- **ID:** SPEC-074
- **Name:** cli/list.ts

### Description
<!-- predictable:module-summary=The List module implements the command that shows started workflow runs and their current status, drawing on workflow loading and resolution to do so. -->
**Areas:** Run Listing

`listWorkflows(repo)` backs `perigee list`: for every workflow `findWorkflows(repo)` finds (those of the repo first, then those of the installed plugins), it loads the script with `loadWorkflow` and writes to stdout `<name>  [<origin>]`, then `  description: <meta.description>`, then `  whenToUse: <meta.whenToUse>` when the meta has one. Contract tests (`*.test.mjs`) beside the workflows are not listed.

### Declarations

`list` — Declares 1 function: `listWorkflows`(`repo`).
