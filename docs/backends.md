# Backends

A backend starts the CLI of an agent for each `agent()` of the workflow and translates its output into the result the script expects. Perigee ships four:

| Backend | CLI | Binary |
| --- | --- | --- |
| `claude-cli` | Claude Code | `claude` |
| `codex-cli` | Codex CLI | `codex` |
| `opencode-cli` | OpenCode | `opencode` |
| `antigravity-cli` | Antigravity CLI | `agy` |

By default every agent goes to `claude-cli`. The [routes file](routes.md) sends an agent to another backend.

That file also takes `"exec": true` rules. An agent with that rule starts no CLI and spends no tokens: Perigee runs the `sh` code block of its prompt directly, with `sh -c`. It is handy for steps that need no model, such as running the tests. The journal and `watch` show it with the backend `exec`.

## Configuration

`~/.perigee/config.json` holds the settings of each backend, and `PERIGEE_HOME` changes that folder. `config.json` does not pick a backend or translate models: an unknown key, such as `defaultBackend` or `models`, stops the run with an error.

```json
{
  "maxConcurrency": 16,
  "agentTimeoutMinutes": 60,
  "backends": {
    "claude-cli": { "permissionMode": "acceptEdits", "settingSources": ["project", "local"] },
    "codex-cli": { "model": "gpt-6-luna", "sandbox": "workspace-write" }
  }
}
```

General keys. These are limits of whoever runs the workflow, not of the workflow: the script decides which agents it starts, but it has no way to set how many run at once or how long they may take.

| Key | Default | What it sets |
| --- | --- | --- |
| `maxConcurrency` | 16 | agents at once across all backends |
| `maxAgents` | 1000 | agents per run |
| `agentTimeoutMinutes` | 60 | the longest an agent may take |

Keys every backend takes, inside `backends`:

| Key | Default | What it sets |
| --- | --- | --- |
| `binary` | the one in the table above | the binary it starts |
| `concurrency` | 6 | agents at once on that backend |
| `model` | none | the model when neither the rule nor the call to `agent()` gives one |

Three options of `run` and `resume` work with every backend:

- `--concurrency N` changes the `concurrency` of each backend.
- `--model MODEL` changes the `model` of each backend.
- `--dangerously-skip-permissions` removes the permissions of the agents. On `claude-cli` it sets the `bypassPermissions` mode, on `codex-cli` the `danger-full-access` sandbox, on `opencode-cli` `autoApprove`, and on `antigravity-cli` `skipPermissions`.

`--language LANGUAGE` changes the `language` of every backend: the language the agents answer in, for example `English`. Only Claude Code has a setting for it. The other CLIs get the sentence `Write every answer in LANGUAGE.` through the closest thing they have: the developer instructions of `codex`, an instructions file of `opencode`, and the prompt of `agy`, which has no option for a system prompt.

## claude-cli

| Key | Default | What it sets |
| --- | --- | --- |
| `auth` | `subscription` | with `subscription`, Perigee removes `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` from the environment of the agents so they use your subscription; with `api-key` it keeps them, and `ANTHROPIC_API_KEY` must be in the environment |
| `permissionMode` | `acceptEdits` | the permission mode of `claude -p` |
| `disallowedTools` | `[]` | tools to forbid, on top of the default ones: `Workflow`, `ScheduleWakeup`, `CronCreate`, `CronDelete` and `RemoteTrigger` |
| `settingSources` | all | the setting sources `claude -p` reads |
| `language` | the one in your Claude Code settings | the language the agent answers in; it wins over the `language` of your Claude Code settings |

`--permission-mode` changes the permission mode of `claude -p` (`acceptEdits`, `auto`, `manual`, `dontAsk` or `plan`) and wins over the one in `config.json`. You can repeat `--disallowed-tools`, one rule per flag, and each rule is added to the tools forbidden by default and to those in `config.json`. Both only affect the `claude-cli` backend.

`--setting-sources` (or `settingSources` in `config.json`) is the comma-separated list of the setting sources `claude -p` reads: `user`, `project` and `local`. With `project,local`, an agent does not load the user's plugins, hooks, skills, `CLAUDE.md` or MCP servers, and its context per turn drops by half. The `.mcp.json` and the `.claude/settings.json` of the repo still apply. Without the option, `claude -p` reads all of them. It only affects the `claude-cli` backend.

Claude Code can start in another mode without telling you: if you ask for `auto` and auto mode is disabled (`disableAutoMode`), it starts in `default`, and in `-p` nobody approves anything. Perigee reads the mode from the `init` event, saves it as `effectivePermissionMode` in the `agent-end` and, if it is not the one you asked for (`manual` counts as `default`), stops the agent as soon as it starts and fails the run with an error that names both modes. The `agent-end` also saves `permissionDenials`: how many times Claude Code denied each tool, without the content of the action.

## codex-cli

| Key | Default | What it sets |
| --- | --- | --- |
| `sandbox` | `workspace-write` | the sandbox of `codex`: `read-only`, `workspace-write` or `danger-full-access` |
| `language` | none | the language the agent answers in; it goes in the developer instructions of every turn |
| `formatTimeoutSeconds` | 300 | the longest each attempt to shape the answer to the `schema` may take; there are three attempts |

The model of the call reaches `codex exec -m` as written.

## opencode-cli

| Key | Default | What it sets |
| --- | --- | --- |
| `autoApprove` | `false` | with `true`, passes `--auto` to `opencode` |
| `variants` | `low`, `medium` and `high` as they are; `xhigh` and `max` go to `high` | the `opencode` variant for each `effort` of `agent()` |
| `language` | none | the language the agent answers in; it goes in a file of the `instructions` of `opencode`, which adds it to its own system prompt |

The model reaches `opencode run --model`, joined to the variant with `#`.

## antigravity-cli

The `antigravity-cli` backend starts `agy` with the prompt on stdin (`--input-format stream-json`). In `config.json` it takes `binary`, `concurrency`, `model`, `mode` (`accept-edits` by default, `auto` or `plan`) and `language`, the language the agent answers in, which goes before the prompt. `--dangerously-skip-permissions` sets its `skipPermissions` and passes `--dangerously-skip-permissions` to `agy`. The effort of `agent()` goes to `--effort` as written. `agy` reports no cost: the usage of the agent has tokens and `costUsd: null`. In `accept-edits`, `agy` denies in headless mode the commands it cannot ask about and still ends well: the `agent-end` counts them in `permissionDenials`. `agy` gets the environment of Perigee as it is: with `GEMINI_HOME`, `AGY_CLI_FORCE_FILE_TOKEN_STORAGE` or `ANTIGRAVITY_APP_DATA_DIR` set (for example, when you run Perigee from an Antigravity or a T3 Code session), `agy` looks for the login there and not in `~/.gemini`, and with no login the agent fails with `not-authenticated`. To use your usual login, run Perigee without those variables.

## Adding a backend

The contract is the `Backend` interface in `src/backends/backend.ts`:

```ts
export interface Backend {
  readonly name: string
  readonly maxConcurrency: number
  run(request: AgentRequest): Promise<AgentResult>
}
```

`run` gets the prompt, the directory, the model, the `effort`, the `schema` and the `agentType` of the call, and returns the output and the usage (tokens, cost, turns and tools). If the agent fails, it throws a `BackendError` with its reason. [failures.md](failures.md) lists the reasons.

The steps, with `antigravity-cli` as the example:

1. **The backend.** `src/backends/<name>/<name>-backend.ts` exports its settings, its defaults and the class. Start the binary with `detached: true` and report its process group with `request.onProcessGroup`, so Perigee can kill it. Honor `request.signal`, write the output to `request.transcriptPath` and save the output you cannot classify to `request.unclassifiedPath`.
2. **The shared pieces.** `agentInstructions` (`src/backends/agent-definition.ts`) gives the instructions of an `agentType`. `schemaProblem` (`src/backends/structured-output.ts`) says why an output does not match the `schema`. `startFailureReason` tells a missing binary from any other failure to start it.
3. **Registering it.** In `src/config/config.ts`: the name in `BACKEND_NAMES`, the type in `Config`, the defaults, the keys in the schema of `config.json`, the options of the command and the instance in `backendsFor`. The routes file accepts the new name with no other change.
4. **The fake binary.** `test/fake-<binary>/` has a script that records its arguments, its stdin and its directory, and returns a recording. `src/testing/fake-<binary>.ts` sets it up for the tests.
5. **The recordings.** `test/fixtures/<name>/` keeps outputs of the real CLI, one per case: text, schema, tools, unknown model, not logged in and usage limit. A script in `scripts/` records them again and removes the paths of your machine. A case you cannot trigger is written by hand with the `.synthetic` suffix.
6. **The tests.** `src/backends/<name>/<name>-backend.test.ts` walks the recordings with the fake binary on the `PATH`. `npm run check` has to pass.
7. **The docs.** A section in this file, the row of the backend in the README and its failure reasons in [failures.md](failures.md).
