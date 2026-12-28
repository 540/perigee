---
predictable: spec
---
## Specification Details
- **ID:** SPEC-061
- **Name:** loader/resolve-workflow.ts

### Description
<!-- predictable:module-summary=Resolves a named workflow reference to its concrete script source, searching installed plugins and project locations and raising an error if no matching workflow is found. -->
**Areas:** Workflow Resolution

`resolve-workflow.ts` finds a workflow script by path or by name. A request that contains `/` or ends in `.mjs` is a path: it is resolved against the current directory and gives the origin `path`, or throws `workflow not found: <request>` when no file exists there. Otherwise a workflow named in `<repo>/.claude/workflows` (every `.mjs` file except `*.test.mjs`, named by its base name) wins with the origin `repo`. Failing that, the plugins installed in `<CLAUDE_CONFIG_DIR or ~/.claude>/plugins/installed_plugins.json` are searched: a plugin counts when one of its installs has the scope `user` or a `projectPath` equal to the repo, and its workflows are named `<plugin>:<file>` (the plugin id up to `@`). A request with `:` must match that full name; a bare request matches every plugin workflow ending in `:<request>`. No match throws `workflow not found: <request>`, and more than one throws `ambiguous workflow <request>: ` followed by every candidate name. `installedPlugins` gives no plugin when the registry is missing or its `plugins` is not an object. `findWorkflows(repo)` lists the repo workflows followed by the plugin workflows.

### Declarations

`resolve-workflow` — Declares 8 functions:
- `claudeConfigDir`() — no requirement inferred
- `workflowsIn`(`dir`, `origin`, `prefix`) — internal, no requirement inferred
- `installedPlugins`(`repo`) — `_dest0` is assumed to be an object
- `repoWorkflows`(`repo`) — internal, no requirement inferred
- `pluginWorkflows`(`repo`) — internal, no requirement inferred
- `findWorkflows`(`repo`) — no requirement inferred
- `isPath`(`requested`) — internal, no requirement inferred
- `resolveWorkflow`(`requested`, `repo`) — can be rejected with the error "workflow not found:" when `the length of the candidates equals 0`; can be rejected with the error "ambiguous workflow" when `the length of the candidates is greater than 1`; can fail with the error `Error`

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other 2.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### resolve-workflow.resolveWorkflow <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
When `resolveWorkflow` is called, if `the length of the candidates equals 0` then the call is rejected with the error "workflow not found:".

<!-- predictable:inferred -->

<!-- predictable:subject=«resolve-workflow».resolveWorkflow -->

- **Code locations:** [src/loader/resolve-workflow.ts:47-63](../../src/loader/resolve-workflow.ts#L47-L63)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/REQ-0001.md -->

##### REQ-0002 [implemented, stated-failure]
When `resolveWorkflow` is called, if `the length of the candidates is greater than 1` then the call is rejected with the error "ambiguous workflow".

<!-- predictable:inferred -->

<!-- predictable:subject=«resolve-workflow».resolveWorkflow -->

- **Code locations:** [src/loader/resolve-workflow.ts:47-63](../../src/loader/resolve-workflow.ts#L47-L63)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/REQ-0002.md -->

### Analysis

#### resolve-workflow.installedPlugins <!-- predictable:group -->

##### ANL-0062 [implemented, verified]
`install` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=resolve-workflow.installedPlugins -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/loader/resolve-workflow.ts:21-34](../../src/loader/resolve-workflow.ts#L21-L34)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/ANL-0062.md -->

#### resolve-workflow.resolveWorkflow <!-- predictable:group -->

##### ANL-0063 [implemented, stated-failure]
Calling `resolveWorkflow` can fail with the error `Error`.

<!-- predictable:analysis -->

<!-- predictable:subject=resolve-workflow.resolveWorkflow -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:sibling-vcs=il3.domain-guard il4.domain-guard -->

<!-- predictable:throws=Error -->

- **Code locations:** [src/loader/resolve-workflow.ts:47-63](../../src/loader/resolve-workflow.ts#L47-L63)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/ANL-0063.md -->

##### ANL-0064 [implemented, verified]
`inRepo` must not be null where this function reads through it.

<!-- predictable:analysis -->

<!-- predictable:subject=resolve-workflow.resolveWorkflow -->

<!-- predictable:vc=il2.null-dereference -->

- **Code locations:** [src/loader/resolve-workflow.ts:47-63](../../src/loader/resolve-workflow.ts#L47-L63)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/ANL-0064.md -->

### Behaviours

#### resolve-workflow.installedPlugins <!-- predictable:group -->

##### BEH-0005 [implemented, violated]
`_dest0` is assumed to be an object. The parsed text could be `null`, a list or a number. The request then fails instead of being rejected. Safe to rely on when the parse result's shape is checked before it is used as an object, or the failure is handled.

<!-- predictable:behaviour -->

<!-- predictable:subject=resolve-workflow.installedPlugins -->

<!-- predictable:vc=site.payload-shape-assumed._dest0.f2cee308 -->

- **Code locations:** [src/loader/resolve-workflow.ts:21-34](../../src/loader/resolve-workflow.ts#L21-L34)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-061/BEH-0005.md -->
