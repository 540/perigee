# Why an agent or a run failed

An agent that fails ends with an `agent-end` with `output: null`, a `reason` (`error`, `schema-mismatch`, `timeout`, `usage-limit`, `spawn-failed` or `cancelled`) and a `failureReason`, a finer closed value:

| `failureReason` | `reason` | Where it comes from |
| --- | --- | --- |
| `binary-not-found` | `spawn-failed` | the `ENOENT` when starting the binary (`claude`, `codex`, `opencode`, `agy` or `sh`) |
| `spawn-failed` | `spawn-failed` | any other error when starting the binary |
| `permission-mode-mismatch` | `spawn-failed` | the `permissionMode` of the `init` event of `claude` is not the one you asked for |
| `not-authenticated` | `spawn-failed` | `claude`: a `result` with `api_error_status: 401`, or an `assistant` message of the agent itself (not of a subagent) with `error: "authentication_failed"` and no HTTP status or a 401 (not logged in, expired login, invalid key); `opencode`: HTTP 401 or `provider.auth`; `agy`: an `AGY_ERROR` with `UNAUTHENTICATED` or `authentication failed`/`required` in the error |
| `usage-limit` | `usage-limit` | `claude`: a `rate_limit_event` with `status: "rejected"`; `codex` and `opencode`: the text of the error; `agy`: a failed turn with an `AGY_ERROR` with `RESOURCE_EXHAUSTED`, or with `429`, `rate limit` or `quota` in the error |
| `api-error` | `error` | `claude`: a `result` with `terminal_reason: "api_error"`, or an `authentication_failed` with another HTTP status (Claude Code marks a 403 from a proxy this way, for example); `opencode`: an error with an HTTP status, which leaves its output in `unclassified/`, or a 429 that is still there after the retries; `agy`: a failure with an `AGY_ERROR` line on stderr |
| `timeout` | `timeout` | the agent went past `--agent-timeout` |
| `killed` | `error` | `claude`, `agy` and `exec`: the process ended by a signal Perigee did not send. `codex` and `opencode` do not look at the signal: they give `unclassified` |
| `schema-mismatch` | `schema-mismatch` | the output does not match the schema |
| `command-failed` | `error` | an `exec` agent exited with a non-zero code or wrote too much |
| `cancelled` | `cancelled` | Perigee stopped the agent: the run was stopped, or the script ended, failed or was aborted by a `spawn-failed` while the agent was still running |
| `unclassified` | `error` | everything else; the output of `claude -p`, `codex`, `opencode` or `agy` is saved in `unclassified/<label>.jsonl` |

With `usage-limit`, the `agent-end` has a `retryAt` (ISO) when `claude` says when the limit resets: the latest `resetsAt` of the rejected windows of the `rate_limit_event`. A `not-authenticated` fails the whole run, like a missing binary, because it would fail the same way in every agent. `claude` with no login honors `--permission-mode`, but with auto mode disabled in its settings it starts in `default`: Perigee still stops it at the `init`, before it calls the model, and since `claude` has already written its `authentication_failed` without calling anything, the reason is `not-authenticated` and not `permission-mode-mismatch`.

The `run-end` and the `run.json` of a `failed` run have, next to the usual `error`, a `failure`: its `reason` and, when an agent is the cause, `agentId`, `label`, `phase` and `retryAt`. The reason is picked in this order. First, the `failureReason` of the agent that failed the run (a `spawn-failed`). Then the usage limit, if any agent hit it. Last, a reason of the run itself: `budget-exhausted`, `agent-limit` (more than 1000 agents) or `workflow-error` (the script threw). The usage limit wins even if the script failed later for another reason, because resuming after the reset is what fixes it. That other error stays in `error`. With the limit, `failure` names the first agent that hit it and `retryAt` is the latest reset of all those that hit it. A `retryAt` in the past reads as "now". A `failed` or `completed` run with failed agents also has `agentFailures`, the list of those agents with `agentId`, `label`, `phase`, `reason` (its `failureReason`) and `retryAt`: this is how you see an agent that ran out of time even if the script went on with its `null`. The agents Perigee stops when the script ends get `cancelled` in their `agent-end` and are not in `agentFailures`: they are not failures of the run, and their `agent-end` comes before the `run-end`. A `stopped` run has neither. `watch` adds both to the end of the `run-end` line.

If `run` or `resume` fail before the run starts, there is no journal: after the error, stderr has a line `perigee: failure: <reason>`, with `workflow-not-found`, `invalid-workflow` or `invalid-config`.
