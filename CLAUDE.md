# Project instructions for agents

## Tasks

GitHub issues are the public record of bugs and requests. The 540 team also tracks its daily work with **bd (beads)**, which is optional: if you don't have it installed, ignore what this file says about beads.

```bash
bd ready              # available work
bd show <id>          # the details of a task
bd update <id> --claim  # take a task
bd close <id>         # close it
```

## Build & Test

Node 24. TypeScript compiled with `tsc`; the tests (`node --test`) import the `.ts` files directly with Node's type stripping.

```bash
npm install                  # dependencies and build to dist/ (prepare)
npm link                     # installs the perigee binary
npm run check                # tsc (src and tools) + biome check + node --test over src/ and tools/
npm run mutate               # table mutation: every output cell of the .cases.ts files needs a test that defends it
npm run smoke                # the smoke workflow test/smoke/smoke.mjs with the real claude and Haiku, and test/smoke/resume.mjs resumed from the cache (costs cents)
npm run differential        # test/differential/reference.mjs through the Workflow tool of claude -p and through perigee, with resume, and a table of differences (costs cents); -- --record records test/fixtures/differential/ again
scripts/record-fixtures.sh   # records test/fixtures/claude-cli/*.jsonl again with the real claude and Haiku
scripts/record-agy-fixtures.sh  # records test/fixtures/antigravity-cli/ again with the real agy and gemini-4-carbon (except usage-limit.synthetic)
```

- **No bead is closed and no pull request is merged with `npm run check` red.** CI (`.github/workflows/pr.yml`) runs it on every pull request. With beads, the pre-commit hook (`.beads/hooks/pre-commit`, through `core.hooksPath`) runs it too and rejects the commit if it fails.
- `npm run smoke` is not part of `npm run check`: you run it by hand, and every ticket that touches a backend or the run adds its own case to it before it is closed.
- `npm run differential` is not part of `npm run check` either. The Claude Code side reads the journal in `<session>/subagents/workflows/<runId>/journal.jsonl` and the state (returned value, `logs`, `status`, `cached` agents) in `<session>/workflows/<runId>.json`; the path comes from the `Transcript dir:` that the `Workflow` tool returns.
- The tests of the `claude -p` backend put the fake binary `test/fake-claude/claude` on the `PATH`: it records its arguments, its stdin and its working directory, and returns the real recording in `test/fixtures/claude-cli/`.
- **No bead that adds or changes tables is closed if `npm run mutate -- <file.cases.ts>` over its `.cases.ts` files leaves `survived` or `no-test` cells.** `--report <path>` writes the JSON report.
- The `**/__cases__/*.cases.ts` files are generated tables of cases and are never edited by hand. Every test that walks a table has the `id` of the row in its name.

## Architecture

Perigee loads a workflow script, runs its code and starts each `agent()` as a process of an agent CLI. Each folder of `src/` is one piece:

- `cli/`: the commands (`run`, `resume`, `watch`, `runs`, `stop`, `list`) and their options.
- `loader/`: finds the workflow by name or by path, parses it and validates its `meta`.
- `config/`: reads and validates `config.json` and merges it with the options of the command.
- `routes/`: reads and validates the routes file.
- `runtime/`: runs the script. It applies the concurrency, the budget, the routes and the failure policy, and cleans up the process groups.
- `backends/`: one backend per CLI (`claude-cli`, `codex-cli`, `opencode-cli`, `antigravity-cli`). It starts the binary and translates its output.
- `exec/`: the backend with no model, for the `"exec": true` rules.
- `journal/`: the directory of each run, with its `journal.jsonl` and its `run.json`.
- `differential/`: compares a Perigee run with the same run in the `Workflow` tool.
- `testing/`: fake binaries and helpers for the tests.

`specs/` has one page per file of `src/`. `docs/workflows.md` explains what a workflow can do.

## Language

Code, comments, commits, docs and issues are in English.
