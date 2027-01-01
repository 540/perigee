---
predictable: spec
---
## Specification Details
- **ID:** SPEC-058
- **Name:** config/config.ts

### Description
<!-- predictable:module-summary=Loads and validates the project configuration, including per-backend settings for the Claude, Codex, and Opencode CLI backends, that governs how workflow runs behave. -->
**Areas:** Config

`loadConfig(stateDir, flags)` reads `<stateDir>/config.json`, or an empty object when the file is missing, and validates it against a closed schema: only the keys `backends` (with `claude-cli`, `codex-cli`, `opencode-cli` and `antigravity-cli`), `maxConcurrency`, `maxAgents` and `agentTimeoutMinutes` are allowed, counts are integers of at least 1, `agentTimeoutMinutes` is a number above 0, and each backend accepts only its own keys and enum values. An invalid file throws `invalid config <path>: ` followed by every problem joined with `; ` (an unknown key reads `unknown key <path>/<key>`, an enum reads `<path> must be one of …`). `claude-cli` with `auth: "api-key"` and no `ANTHROPIC_API_KEY` in the environment throws as well. Each backend gets its defaults overlaid by the file; the defaults are `maxConcurrency` 16, `maxAgents` 1000, `agentTimeoutMinutes` 60 and no default model. The flags then win over the file: `concurrency` (`--concurrency`) sets the `concurrency` of every backend (not `maxConcurrency`), `model` (`--model`) sets the default model of every backend, `agentTimeoutMinutes` (`--agent-timeout`) sets the timeout, and `skipPermissions` (`--dangerously-skip-permissions`) gives `claude-cli` the permission mode `bypassPermissions` (over `--permission-mode`), `codex-cli` the sandbox `danger-full-access`, and `opencode-cli` `autoApprove` and `antigravity-cli` `skipPermissions` true. The forbidden tools of `claude-cli` are the union, without duplicates, of its defaults, the file and every `--disallowed-tools` flag; The `settingSources` of `claude-cli` must be a non-empty list of distinct names from `SETTING_SOURCES` (`user`, `project`, `local`); `--setting-sources` replaces those of the file, and with neither the value is `null`. Every backend accepts a non-empty `language`; `language` (`--language`) replaces it on every backend, and with neither the value is `null`. `configuredRunOptions(config, routes)` builds one backend of each kind with its settings and its configured model as default model, uses `claude-cli` as the default backend, converts the timeout to milliseconds, and records the config with the path of the routes file (or null) as `effectiveConfig`.

### Declarations

`config` — Declares 4 functions:
- `describeError`(`error`) — internal, no requirement inferred
- `loadConfig`(`stateDir`, `flags`) — requires `validate`(`file`) returns true [verified]; can fail with the error "invalid config"; throws `Error` when `validate`(`file`) returns true and the `auth` of `claude` is equal to "api-key" and the `ANTHROPIC_API_KEY` of the `env` of `process` is missing or falsy [verified]
- `backendsFor`(`config`) — internal, no requirement inferred
- `configuredRunOptions`(`config`, `routes`) — no requirement inferred

A `[verified]` requirement is one the operation checks itself.

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, verified]` — the operation checks this and refuses when it fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[verified]` on the card above and `[implemented, verified]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.

`falsy` is JavaScript's word for a value that counts as false in a condition: `false`, `0`, an empty string, `null`, `undefined` or `NaN`. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### config.loadConfig <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `loadConfig` can fail with the error "invalid config".

<!-- predictable:inferred -->

<!-- predictable:subject=config.loadConfig -->

- **Code locations:** [src/config/config.ts:144-195](../../src/config/config.ts#L144-L195)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-058/REQ-0001.md -->

### Analysis

#### config.loadConfig <!-- predictable:group -->

##### ANL-0055 [implemented, verified]
`loadConfig` throws `Error` unless `validate`(`file`) returns true — one of 2 ways `loadConfig` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=config.loadConfig -->

<!-- predictable:vc=il1.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`config.loadConfig` only works when `validate`(`file`) returns true. -->

- **Code locations:** [src/config/config.ts:144-195](../../src/config/config.ts#L144-L195)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-058/ANL-0055.md -->

##### ANL-0056 [implemented, verified]
`loadConfig` throws `Error` when `validate`(`file`) returns true and the `auth` of `claude` is equal to "api-key" and the `ANTHROPIC_API_KEY` of the `env` of `process` is missing or falsy — one of 2 ways `loadConfig` can raise this error, each with its own row.

<!-- predictable:analysis -->

<!-- predictable:subject=config.loadConfig -->

<!-- predictable:vc=il2.domain-guard -->

<!-- predictable:throws=Error -->

<!-- predictable:canonical=`config.loadConfig` only works when it is not the case that (`validate`(`file`) returns true and the `auth` of `claude` is equal to "api-key" and the `ANTHROPIC_API_KEY` of the `env` of `process` is missing, empty, zero or false). -->

- **Code locations:** [src/config/config.ts:144-195](../../src/config/config.ts#L144-L195)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-058/ANL-0056.md -->
