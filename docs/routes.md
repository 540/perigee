# Agent routes

By default every agent of a run goes to the `claude-cli` backend. A JSON routes file, which only Perigee reads, is the one place that picks the backend and the model of an agent:

```json
{
  "*": [{ "match": { "model": "haiku" }, "backend": "codex-cli", "model": "gpt-6-luna" }],
  "implement": [
    { "match": { "label": "review:*" }, "backend": "codex-cli" },
    { "match": { "phase": "Plan", "agentType": "acme:planner" }, "model": "opus" },
    { "match": { "label": "test:*" }, "exec": true }
  ]
}
```

- Each key is the `meta.name` of a workflow. `*` applies to all of them. The rules of `*` come first and those of the workflow after.
- The last rule that matches wins, as a whole: its fields are not merged with those of other rules.
- `match` takes `label`, `phase`, `model` and `agentType`, and every one you write has to match. `match: {}` matches every agent.
- A value takes the `*` wildcard and no other syntax. An agent with no value for a selector does not match it.
- `model` is the `model` option as the call to `agent()` writes it. `phase` is the phase the journal records for the agent.
- A rule gives `backend` (`claude-cli`, `codex-cli`, `opencode-cli` or `antigravity-cli`), `model` or both. With no `backend`, the agent goes to `claude-cli`.
- The model is the one of the rule. If the rule has none, it is the one of the call. If the call has none, it is the `model` of the backend it goes to in `config.json`.
- Perigee does not translate model names: the backend gets the model as written. If a rule sends a call with `model: 'haiku'` to `codex-cli`, `opencode-cli` or `antigravity-cli` and gives no `model`, the backend gets `haiku` and fails with its usual unknown-model error, and `agent()` returns `null`. To translate a Claude model, the rule gives the `model` of the other backend.
- An agent with no rule runs as if there were no file.
- An `"exec": true` rule starts no model: Perigee runs with `sh -c` the first code block of the prompt whose language is `sh` or `bash`, in the directory of the run and with the environment of Perigee. In Claude Code, an agent with `Bash` reads the same prompt and runs the same block, so the script does not change. An `exec` rule takes no `backend` and no `model`.
- With exit code 0, the agent returns the stdout with no spaces at the start or the end. With a `schema`, the stdout has to be JSON that matches the schema. A prompt with no `sh` or `bash` block, a non-zero exit (the error has the code and the end of the stderr) or JSON that does not match the schema make the agent fail, and `agent()` returns `null`. A background command does not block the `exec` agent even if it does not redirect `stdout`/`stderr`, and when the run ends, fails or is stopped, Perigee kills the recorded process groups of its agents (`SIGTERM`, 5 s of grace, then `SIGKILL`).
- An `exec` agent spends no tokens and no `--budget`. It takes a slot of `maxConcurrency` and counts towards the agent limit, but it takes no slot of any backend. The journal and `watch` show it with the backend `exec`.
- Each backend keeps its own `concurrency`, and `maxConcurrency` limits all of them together. Changing the backend or the model, or adding or removing an `exec` rule, invalidates the `resume` cache for that agent.

Two common rules:

- The whole run on Codex: `{ "*": [ { "match": {}, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.
- A model alias, which sends to Codex every call with `model: 'haiku'`: `{ "*": [ { "match": { "model": "haiku" }, "backend": "codex-cli", "model": "gpt-6-luna" } ] }`.

Perigee uses the first file that exists, and does not merge them:

1. `--routes FILE` of `run` or `resume`. A file that does not exist is an error.
2. `.perigee/routes.json` in the directory of the run (`--cwd`).
3. `routes.json` in `PERIGEE_HOME` (`~/.perigee/routes.json`).

With no file, Perigee changes nothing and says nothing. Perigee validates the file before it starts: invalid JSON, an unknown key, an unknown backend, a rule with no `backend`, `model` or `exec`, or an `exec` rule with `backend` or `model` stop the run before the first agent, with the file and the path of the problem in the message.

At the end, the journal records an `unmatched-route` event for each rule of `*` or of the workflow that matched no agent, and `watch` shows it. `resume` looks for the file again in the same order from the directory of the run, and `run.json` saves the path of the file it used in `effectiveConfig.routes`.

If an orchestrator runs Perigee in a worktree of the repository, only a `.perigee/routes.json` committed to the repository reaches that worktree. The file in `PERIGEE_HOME` applies to every run on that machine whose repository has none.

The settings of each backend are in [backends.md](backends.md).
