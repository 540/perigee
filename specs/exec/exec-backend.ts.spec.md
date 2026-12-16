---
predictable: spec
---
## Specification Details
- **ID:** SPEC-092
- **Name:** exec/exec-backend.ts

### Description
<!-- predictable:module-summary=ExecBackend is the backend of an exec rule: it runs the sh block of the prompt with sh and gives its output, with no model and no tokens. -->
**Areas:** Exec Backend

`ExecBackend` implements `Backend` with the name `exec` and an infinite `maxConcurrency`, so the runtime gives it no backend slot. It receives the name of its rule (`exec rule <match as JSON>`) and puts it at the start of each error message. `run(request)` takes the block of `shellBlock` (`src/exec/shell-block.ts`) and runs it with `sh -c` in `request.cwd`, with the environment of the perigee process, no stdin, and in its own process group, reporting its `pgid` via `request.onProcessGroup`. The abort of `request.signal` (the agent timeout or the stop of the run) kills that process group with `SIGKILL`, so the commands that the block starts also end, and `run` rejects with the reason of the signal. A signal that aborted before the start runs nothing. A command that the block leaves in the background stays alive after the block ends (until the run ends or is stopped), even without redirecting stdout/stderr: when `sh` exits and no process remains in its group, `run` waits for `close` to flush all output; when a background process remains in the group, `run` settles shortly after `exit` without blocking on inherited pipes. `run` keeps only the last 2000 characters of stderr, and it kills a block that prints more than 10,000,000 characters of stdout (`error`, `<rule>: the sh block printed more than 10000000 characters`).

- No sh or bash block: `BackendError('error', '<rule>: the prompt has no fenced sh or bash block')`.
- Exit code 0: the output is stdout with no leading or trailing white space. With `request.schema`, stdout must parse as JSON (`schema-mismatch`, `<rule>: the sh block exited with code 0 and its output is not JSON`) and pass `schemaProblem` (`src/backends/structured-output.ts`), the validator of every backend (`schema-mismatch`, `<rule>: the sh block exited with code 0 and its output does not match the schema: <problem>`). The two messages end with `: <stderr>` when stderr is not empty.
- Any other exit: `BackendError('error', '<rule>: the sh block exited with code <code>: <last 2000 characters of stderr>')`, or `was killed by <signal>` for an exit by a signal.
- `sh` that cannot start: `BackendError('spawn-failed', 'sh could not start: …')`.

Each error also gives `details.failureReason`: `command-failed` for an exit other than 0 and for a stdout over the limit, `killed` for an exit by a signal, `binary-not-found` for an `sh` that is not there (`ENOENT`) and `spawn-failed` for any other start failure, `schema-mismatch` for the two schema errors, and `unclassified` for a prompt with no block.

The usage is zero tokens, a cost of 0, 0 turns, no tool calls and no models.

### Declarations

`exec-backend` — Declares 2 functions: `runShell`(`block`, `request`) (internal) and `withStderr`(`message`, `stderr`) (internal).

`ExecBackend` — Declares 3 operations: `constructor`(`rule`), `run`(`request`) and `#structured`(`stdout`, `schema`, `stderr`) (internal).

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it.
