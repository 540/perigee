---
predictable: spec
---
## Specification Details
- **ID:** SPEC-066
- **Name:** backends/claude-cli/claude-cli-backend.ts

### Description
<!-- predictable:module-summary=This module implements the Claude CLI backend, adapting the Claude Code command-line tool as a runtime backend for executing workflow agents and parsing its structured result and usage events. -->
**Areas:** Claude CLI Backend

`ClaudeCliBackend` implements `Backend` with the name `claude-cli` and the `maxConcurrency` of its settings (`concurrency`; `CLAUDE_CLI_DEFAULTS` gives `claude`, `subscription`, 6, `acceptEdits`, the disallowed tools `Workflow`, `ScheduleWakeup`, `CronCreate`, `CronDelete` and `RemoteTrigger`, `null` setting sources and `null` language). `SETTING_SOURCES` lists the sources of settings claude can read: `user`, `project` and `local`. `run(request)` starts the configured binary as `claude -p --output-format stream-json --verbose` with the permission mode, `--no-session-persistence`, `--setting-sources` with the setting sources joined by commas when they are not `null` (with `null` it passes no `--setting-sources`, so claude reads every source), `--settings` with the default output style and, when `language` is not `null`, that `language`, which wins over the one in the settings of the user, the disallowed tools and the flags the request asks for (schema, model, effort, agent type), in `request.cwd`, in a process group of its own, with `PERIGEE_RUN_PID` set to the pid of the process that runs the agents and, with `subscription` auth, without `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN`. It writes the prompt to stdin, never to the arguments, gives the pid of the group to `request.onProcessGroup`, and appends every chunk of stdout to `request.transcriptPath` when there is one. A `claude` that exits before it reads the prompt closes stdin; the backend ignores that write error and names the failure from the exit, so perigee does not crash.

When the `init` event reports a permission mode other than the requested one (`manual` is reported as `default`), it kills claude at once and fails with `spawn-failed` and `claude started in permission mode "<effective>" instead of "<requested>"`, with a hint about `disableAutoMode` when `auto` was requested; an `init` event with no `permissionMode` skips the check. A successful result, and every failure after the `init`, carry the mode claude reports in `effectivePermissionMode`.

While claude runs, it reports to `request.onCommand` each command that the agent, or a subagent of it, waits for, with its `task_id`: `start` when the wait begins and `end` when it stops. A `system` `task_started` of a `local_bash` with `is_backgrounded: false` is a command waited for in the foreground until its `task_notification`, or a `task_updated` whose `patch` gives a `status` other than `running`, closes it; a `task_updated` that sets `is_backgrounded: true` turns it into a command in the background. A command in the background, started so or moved there, is waited for only once the turn has ended (a `result` line with no `assistant` or `user` line after it) and while no delegation to a subagent or a workflow (`local_agent`, `local_workflow`) is open; an `assistant` or `user` line, or a delegation starting, stops the wait and reports `end`. A delegation itself reports nothing, and an `end` is reported only for a command whose `start` was reported.

When claude ends, a missing binary fails with `spawn-failed`, an aborted request kills the process group and fails with the abort reason, a rejected `rate_limit_event` fails with `usage-limit`, and a result with an `api_error` fails with `error` and the API message. Any other non-zero exit, missing result, result with an error or output that is not JSON lines fails with `error`, `claude -p failed with exit code <code>: <stderr>`, and saves the whole stdout to `request.unclassifiedPath`. A result whose structured output does not match the request schema fails with `schema-mismatch`. Otherwise it gives the result text, or the structured output when the request has a schema, with the usage: the tokens and cost of every model of `modelUsage` added up, the number of turns, the tool calls of the assistant messages by name, and the `permission_denials` of the result counted by tool name (also on failures that have a result).

Every failure also gives `details.failureReason`, decided from what claude reports, with the last `result` event when there are several:

- `binary-not-found` for a binary the spawn does not find (`ENOENT`), `spawn-failed` for any other start failure.
- `permission-mode-mismatch` for the mode check above. When claude, killed on that `init`, had already written that it is not authenticated (as a claude with no session does before any call to the model), the failure is `not-authenticated` instead, still with `effectivePermissionMode`; the kill happens on the `init` as before.
- `not-authenticated`, with `spawn-failed`, so the run fails, and `claude -p is not authenticated: <result text>`: a result with `api_error_status` 401, or an `assistant` message of the agent itself (no `parent_tool_use_id`) with `error: "authentication_failed"` and no HTTP status or 401. An `authentication_failed` with another status, such as a 403, is an `api-error`.
- `usage-limit`, with `retryAt`: the latest `resetsAt` (seconds) of the rejected `rate_limit_event`, from its own `resetsAt` and its rejected `unifiedWindows`; no `retryAt` when it has none.
- `api-error` for a result with an error and `terminal_reason: "api_error"`, or with an `authentication_failed` that is not a missing session.
- `killed` for an exit by a signal perigee did not send, `claude -p was killed by <signal>: <stderr>`, which also saves stdout to `request.unclassifiedPath`.
- `schema-mismatch` for the schema check, and `unclassified` for every other failure.

### Declarations

`ClaudeCliBackend` — Declares 2 operations:
- `constructor`(`settings`) — requires `settings` is not null [violated]
- `run`(`request`) — requires the `signal` of `request` is not null [verified]; `startError` is not null [verified]; `events` is not null [verified]

A `[verified]` requirement is one the operation checks itself.

`claude-cli-backend` — Declares 10 functions:
- `authEnv`(`settings`) — internal, no requirement inferred
- `buildEnv`(`settings`) — internal, no requirement inferred
- `agentDefinitionArgs`(`_pattern`) — internal, no requirement inferred
- `buildArgs`(`request`, `settings`) — internal, no requirement inferred
- `parseEvents`(`stdout`) — internal, no requirement inferred
- `isResult`(`event`) — internal, no requirement inferred
- `isUsageLimit`(`event`) — internal, no requirement inferred
- `tokensOf`(`usage`) — internal, no requirement inferred
- `toolCallsOf`(`events`) — internal, no requirement inferred
- `usageOf`(`result`, `events`) — internal, no requirement inferred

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

#### ClaudeCliBackend.constructor <!-- predictable:group -->

##### ANL-0038 [implemented, violated]
`ClaudeCliBackend.constructor` only works when `settings` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.constructor -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:324-327](../../../src/backends/claude-cli/claude-cli-backend.ts#L324-L327)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0038.md -->

#### ClaudeCliBackend.run <!-- predictable:group -->

##### ANL-0039 [implemented, verified]
`ClaudeCliBackend.run` only works when the `signal` of `request` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il2.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:329-476](../../../src/backends/claude-cli/claude-cli-backend.ts#L329-L476)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0039.md -->

##### ANL-0040 [implemented, verified]
`ClaudeCliBackend.run` only works when `startError` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il1.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:329-476](../../../src/backends/claude-cli/claude-cli-backend.ts#L329-L476)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0040.md -->

##### ANL-0041 [implemented, verified]
`ClaudeCliBackend.run` only works when `events` is not null.

<!-- predictable:analysis -->

<!-- predictable:subject=ClaudeCliBackend.run -->

<!-- predictable:vc=il3.null-dereference -->

<!-- predictable:sibling-vcs=il4.null-dereference -->

- **Code locations:** [src/backends/claude-cli/claude-cli-backend.ts:329-476](../../../src/backends/claude-cli/claude-cli-backend.ts#L329-L476)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-066/ANL-0041.md -->
