---
predictable: spec
---
## Specification Details
- **ID:** SPEC-085
- **Name:** runtime/semaphore.ts

### Description
<!-- predictable:module-summary=The Semaphore module provides a concurrency primitive used by the workflow runtime to limit how many operations run simultaneously. -->
**Areas:** Concurrency and Budget

`Semaphore` limits how many tasks run at once. `new Semaphore(size)` starts with `size` free slots. `run(task)` takes a free slot and starts `task` at once; with no free slot it waits, and waiting calls start in the order they arrived. When `task` settles, resolved or rejected, its slot passes straight to the oldest waiting call, or becomes free again when none waits. `run` resolves with the value of `task` and rejects with its error. The runtime uses one `Semaphore` for the workflow concurrency and one per backend for its `maxConcurrency`.

### Types

`Semaphore` — Declares 2 operations: `constructor`(`size`) and `run`(`task`).
