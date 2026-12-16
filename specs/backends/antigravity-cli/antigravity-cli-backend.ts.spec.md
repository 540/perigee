---
predictable: spec
---
## Specification Details
- **ID:** SPEC-107
- **Name:** backends/antigravity-cli/antigravity-cli-backend.ts

### Description
**Areas:** Antigravity CLI Backend

`AntigravityCliBackend` (name `antigravity-cli`) runs each agent as one `agy` process in the `cwd` of the request, with `--output-format stream-json --input-format stream-json`. It writes the prompt to stdin as one line `{"event":"user","message":{"role":"user","content":<prompt>}}` and then closes stdin, so `agy` runs one turn and exits. The prompt never goes in argv: `-p` takes the prompt as its value. The process gets the environment of perigee with `PERIGEE_RUN_PID`, starts in its own process group (`detached`), gives that group to `onProcessGroup`, and the backend kills the group when the signal of the request aborts; then the run rejects with the reason of the signal. A signal that is aborted before `run` rejects at once and does not start `agy`. `agy` gets the environment as it is: with `GEMINI_HOME`, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE` or `ANTIGRAVITY_APP_DATA_DIR` set, for example inside a session of Antigravity or T3 Code, it reads its login from there and not from `~/.gemini`. An `agy` that exits before it reads stdin closes the pipe; the backend ignores that write error and names the failure from the exit.

Settings (`AntigravityCliSettings`, defaults `ANTIGRAVITY_CLI_DEFAULTS`): `binary` (`agy`), `concurrency` (6), `mode` (`accept-edits`; also `auto` or `plan`, given to `--mode`) and `skipPermissions` (`false`). With `skipPermissions`, the backend passes `--dangerously-skip-permissions` and no `--mode`. The model of the request goes to `--model` as written and the effort to `--effort` as written (`agy` takes `none`, `low`, `medium`, `high`, `xhigh` and `max`); with no model or no effort the flag is absent. A schema goes to `--json-schema` as JSON. The backend never passes `--print-timeout`: the agent timeout of perigee stops a run that does not end.

`agy` has no option for a system prompt and its `--agent` names agents of `agy`, so for an `agentType` the backend puts the definition of the Claude agent (`agentInstructions`) and a blank line before the prompt. When the definition is missing, `run` rejects with `BackendError('error', 'no agent definition found for <agentType>')` before it starts `agy`.

`agy` writes NDJSON lines with an `event` key: `init` (`init.model`, `init.permission_mode`), `step_update` and `result` (`status`, `response`, `structured_output`, `num_turns`, `usage`, `error`, `denied_actions`). The backend appends all of stdout to `transcriptPath`. A run succeeds when `agy` exits with 0 and its last `result` has `status` `SUCCESS`. With no schema the output is `result.response` without its last newline. With a schema the output is `result.structured_output`, which `schemaProblem` checks against the schema of the request; a missing value rejects with `schema-mismatch` also when the schema accepts anything, and a wrong value rejects with `schema-mismatch` too. That is the path of a schema that `agy` cannot satisfy: it tries again a few times and then ends with `SUCCESS` and no `structured_output`.

Usage: `result.usage` is the sum of all the steps. `inputTokens` is `input_tokens`, `outputTokens` is `output_tokens` plus `thinking_tokens`, `cacheReadTokens` is `cache_read_tokens`; `cacheWriteTokens` is 0 and `costUsd` is `null`, because `agy` gives neither. `turns` is `num_turns`. `toolCalls` counts each `step_update` of `step_type` `tool` once for each `step_index`, by `tool_name`. `permissionDenials` counts `denied_actions` by `action`: in `accept-edits`, `agy` denies a command that headless mode cannot ask about and still ends with `SUCCESS`. `models` gives the tokens to `init.model`, else to the model of the request. `effectivePermissionMode` is `init.permission_mode` (`request-review`, or `always-proceed` with `--dangerously-skip-permissions`).

Commands: while stdout streams, a `step_update` of `step_type` `tool` with `tool_name` `run_command` and `state` `ACTIVE` calls `onCommand('start', <step_index>)`; the `step_update` of that step with `DONE` or `ERROR` calls `onCommand('end', <step_index>)`. When the signal aborts, each open command ends at once, before the agent ends, and later lines report no command.

Failures, in this order. Every failure after the start carries `effectivePermissionMode` and, when there is a `result`, `permissionDenials`.
- The binary does not start: `spawn-failed`, with `binary-not-found` for an ENOENT.
- A failed run (exit code other than 0, no `result`, or a `status` other than `SUCCESS`) with an `AGY_ERROR: <json>` line on stderr of `status` `RESOURCE_EXHAUSTED`, or with `429`, `rate limit`, `quota` or `RESOURCE_EXHAUSTED` in `result.error` or in the `short_error` of `AGY_ERROR`: `usage-limit`. A run that succeeds after such a line on stderr succeeds.
- A failed run with an `AGY_ERROR` of `status` `UNAUTHENTICATED`, or with `authentication required` or `authentication failed` in `result.error` or stderr: `spawn-failed` with `not-authenticated`, which fails the run. With stdin as input, `agy` with no session fails at once and does not wait for the OAuth login.
- A process that a signal killed: `error` with `killed`.
- Another failed run: `error` with `api-error` when stderr has an `AGY_ERROR` line, else `unclassified`. The message gives the exit code and `result.error`, else the `short_error` of `AGY_ERROR`, else stderr. Both write stdout to `unclassifiedPath`.

`scripts/record-agy-fixtures.sh` records `test/fixtures/antigravity-cli/` with the real `agy`: stdout in `<name>.jsonl`, stderr in `<name>.stderr`. `usage-limit.synthetic` is written by hand, because no real sample of a quota error exists yet. The tests run the fake binary `test/fake-agy/agy`, which records argv, stdin and cwd and replays a fixture.
