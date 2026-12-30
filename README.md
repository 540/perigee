# Perigee

Perigee runs Claude Code workflows (the `.mjs` scripts of the `Workflow` tool) outside a Claude Code session. Each `agent()` in the script runs as its own process of an agent CLI: Claude Code, Codex, OpenCode or Antigravity. The state of every run is saved to disk, so you can watch it, stop it and resume it.

## Requirements

- Node 24 or later.
- The CLI of each backend your run uses, on your `PATH` and logged in. With no routes file, every agent goes to `claude-cli`, so you don't need the others. The [Backends](#backends) table says which CLI each one needs.
- The plugins and agents your workflow uses, installed in your Claude Code just as if you ran it with the `Workflow` tool.

## Install

```bash
git clone https://github.com/540/perigee.git
cd perigee
npm install   # installs the dependencies and builds to dist/
npm link      # puts the perigee command on your PATH
```

Up to version 0.6.0 the command was called `perigeo`. The [1.0.0 release](https://github.com/540/perigee/releases/tag/v1.0.0) explains how to move to `perigee`.

## Usage

Run it from the repository the workflow will work on:

```bash
perigee --version                               # the installed version
perigee list                                    # workflows in .claude/workflows/ and in your installed plugins
perigee run implement --args '{"ticket":"X"}'   # by name or by path to a .mjs; prints the runId and follows the run
perigee watch <runId>                           # follow a run
perigee runs                                    # the saved runs
perigee stop <runId>                            # stop a run (and clean up its process groups)
perigee resume <runId>                          # resume a run, reusing the agents that already finished
```

`run` leaves the run in the background: closing the view with Ctrl+C does not stop it. Use `--foreground` to keep it in the foreground.

Options for `run` and `resume`: `--concurrency N`, `--agent-timeout MINUTES`, `--model MODEL`, `--budget TOKENS`, `--permission-mode MODE`, `--disallowed-tools RULE`, `--setting-sources LIST`, `--language LANGUAGE`, `--routes FILE` and `--dangerously-skip-permissions`.

`--concurrency`, `--model` and `--dangerously-skip-permissions` work with every backend. `--permission-mode`, `--disallowed-tools` and `--setting-sources` only affect `claude-cli`. `--language` affects `claude-cli` and `codex-cli`. [docs/backends.md](docs/backends.md) has the details of each one.

Runs are saved in `~/.perigee/runs/<runId>/` (`journal.jsonl`, `run.json` and the output of each agent in `agents/`). Set `PERIGEE_HOME` to change that folder.

If an agent or a run fails, [docs/failures.md](docs/failures.md) explains each reason.

## Backends

A backend starts an agent CLI and translates its output. By default every agent goes to `claude-cli`.

| Backend | CLI | Login |
| --- | --- | --- |
| `claude-cli` | Claude Code (`claude`) | `claude`, then `/login`, with your subscription |
| `codex-cli` | Codex CLI (`codex`) | the CLI's own login |
| `opencode-cli` | OpenCode (`opencode`) | the CLI's own login |
| `antigravity-cli` | Antigravity CLI (`agy`) | your Google login |

- A [routes file](docs/routes.md) sends each agent to a backend, changes its model, or runs the `sh` block of its prompt with no model at all.
- `~/.perigee/config.json` holds the [settings of each backend](docs/backends.md#configuration).
- To add a backend, follow [docs/backends.md](docs/backends.md#adding-a-backend).

## Docs

- [docs/workflows.md](docs/workflows.md): what a workflow can do, and where Perigee differs from the `Workflow` tool.
- [docs/routes.md](docs/routes.md): the routes file.
- [docs/backends.md](docs/backends.md): the settings of each backend, and how to add one.
- [docs/failures.md](docs/failures.md): why an agent or a run failed.

## Limits

Perigee does not support two features of the `Workflow` tool yet. A script that uses them fails with `… is not supported in this version of perigee`:

- `isolation: 'worktree'` in a call to `agent()`.
- `workflow()`, which runs another workflow as a step.

[docs/workflows.md](docs/workflows.md) marks the other differences with the `Workflow` tool as "With Perigee".

## Versioning

Since 1.0.0, Perigee follows semantic versioning. This is the contract it covers:

- The commands and their options.
- The keys of `config.json` and of the routes file.
- The `PERIGEE_HOME` and `PERIGEE_RUN_PID` variables, and the `~/.perigee` and `.perigee/` folders.
- The events and fields of `journal.jsonl` and `run.json`.
- The `perigee:` lines on stderr and the `runId` that `run` prints.

A change that breaks anything on that list bumps the major version. A new command, option, key, event, field or backend does not break the contract.

## Development

See [CLAUDE.md](CLAUDE.md) for the check commands (`npm run check`, `smoke`, `mutate`, `differential`) and [docs/workflows.md](docs/workflows.md) for what a workflow can do.

## Contributing

Contributions are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) tells you how to report a bug, what a pull request needs, and where to start if you want to add a backend.

To report a security problem, follow [SECURITY.md](SECURITY.md).

## License

The code and the docs are under the [Apache License 2.0](LICENSE). The 540 name is not part of that license, and Perigee is not related to the makers of the tools it runs (see [NOTICE](NOTICE)).
