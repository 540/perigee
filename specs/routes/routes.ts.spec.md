---
predictable: spec
---
## Specification Details
- **ID:** SPEC-090
- **Name:** routes/routes.ts

### Description
<!-- predictable:module-summary=Routes loads and validates the routes file and picks, for each agent of a run, the last rule of the file that matches it. -->
**Areas:** Agent Routes

`routesPath(flag, cwd, home)` gives the first routes file that exists, with no merge: the `--routes` flag (a missing file is an error), then `.perigeo/routes.json` in the directory of the run, then `routes.json` in `PERIGEO_HOME`. `loadRoutes` reads that file and validates it with Ajv against a schema built from the backend names it receives. A rule gives `backend`, `model` or both, or `exec: true` alone: `exec` accepts only `true`, and a rule with `exec` must not give `backend` or `model`. An invalid JSON, an unknown key at any level, an unknown backend, an empty selector or model, an `exec` that is not `true`, a rule with no `backend`, no `model` and no `exec`, and a rule with `exec` and `backend` or `model` throw `invalid routes <path>: <JSON path of each fault>`. With no file it returns `undefined`. The runtime receives the loaded `Routes` and never a file path.

`workflowRouter(routes, workflow)` takes the rules of the `*` section and then the rules of the `workflow` section. `route(agent)` returns the last rule whose `match` matches the agent, whole, or `undefined`. A match needs every selector it gives (`label`, `phase`, `model`, `agentType`) to match; `{}` matches every agent. A value is a glob where `*` matches any text and every other character matches itself. An agent with no value, or an empty value, for a selector does not match it. `unmatched()` lists each rule of the two sections that matched no agent, with its section, its index and its `match`. A rule that matched an agent and lost to a later rule is not in the list. An `exec` rule is matched and listed like any other rule.

`routes.ts` — Routes. No requirements recorded yet.

### Declarations

`routes` — Declares 10 functions:
- `schemaFor`(`backends`) — internal, no requirement inferred
- `describeError`(`error`) — internal, no requirement inferred
- `relevantErrors`(`errors`) — internal, no requirement inferred
- `routesPath`(`flag`, `cwd`, `home`) — can fail with the error "routes file not found:"
- `parse`(`path`) — internal; can fail with the error "invalid routes"
- `loadRoutes`(`_pattern`, `backends`) — can fail with the error "invalid routes"; can fail with the error "routes file not found:" — it delegates to `routesPath`, which enforces that precondition
- `globPattern`(`glob`) — internal, no requirement inferred
- `matches`(`match`, `agent`) — internal, no requirement inferred
- `sectionRules`(`routes`, `section`) — internal, no requirement inferred
- `workflowRouter`(`routes`, `workflow`) — no requirement inferred
