---
predictable: spec
---
## Specification Details
- **ID:** SPEC-056
- **Name:** cli/main.ts

### Description
<!-- predictable:module-summary=The Main module is the CLI entry point that parses command-line arguments and flags to dispatch perigeo's run, resume, watch, stop, and list operations. -->
**Areas:** Run Launcher

`run` and `resume` load the routes file before any agent, with `loadRoutes` and the names in `BACKEND_NAMES`. `run` looks from the directory of the run; `resume` looks from the `repo` that `run.json` records, so it finds the same files as the run. `run` loads the file before it detaches, so an invalid file fails in the parent process, and it forwards `--routes` as an absolute path to the child. A foreground `run` or `resume` writes one line `perigeo: warning: route <section>[<index>] <match as JSON> matched no agent` to stderr for each rule that matched no agent; stdout keeps only the result.

`main.ts` — Main. Can fail: “`main` can fail with the error "usage: perigeo --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--dangerously-skip-permissions] [--routes FILE]".” 1 requirement: 1 violated. 24 stated failures.

### Declarations

`main` — Declares 21 functions:
- `version`() — internal; `JSON.parse(…)` is assumed to be an object
- `stateDir`() — internal, no requirement inferred
- `runDirOf`(`runId`) — internal, no requirement inferred
- `formatResult`(`result`) — internal, no requirement inferred
- `printResult`(`result`) — internal, no requirement inferred
- `watch`(`runId`) — internal, no requirement inferred
- `stop`(`runId`) — internal, no requirement inferred
- `stopSignal`() — internal, no requirement inferred
- `starts`(`runId`) — internal, no requirement inferred
- `waitForStart`(`runId`, `pid`, `before`) — internal; can fail with the error `run`
- `forwardedFlags`(`values`) — internal, no requirement inferred
- `detach`(`runId`, `args`) — internal; can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition
- `parseBudget`(`value`) — internal; can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" when `the match equals null`
- `parsePositive`(`flag`, `value`, `valid`) — internal; can fail with the error "--"
- `parsePermissionMode`(`value`) — internal; can fail with the error "--permission-mode expects one of"
- `config`(`values`) — internal; can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition; can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition
- `routes`(`values`, `repo`) — internal; can fail with the error "routes file not found:" and the error "invalid routes" — it delegates to `loadRoutes`, which enforces that precondition
- `run`(`file`, `repo`, `values`) — internal; can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" — it delegates to `parseBudget`, which enforces that precondition; can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition; can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition; can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition
- `warn`(`message`) — internal, no requirement inferred
- `resume`(`runId`, `values`) — internal; can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition; can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition; can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition
- `main`(`argv`) — internal; can fail with the error "usage: perigeo --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--dangerously-skip-permissions] [--routes FILE]"; can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" — it delegates to `parseBudget`, which enforces that precondition; can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition; can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition; can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition

### Notation

A requirement is a condition an operation needs in order not to fail in the way its own row names — an operation with several failures carries a row for each, and meeting one says nothing about the others. Some a caller supplies, others the operation establishes and checks itself. Nobody has checked the callers.

`implemented` — the operation exists in the code; every machine-written row carries it.

Tags: `[implemented, violated]` — the analysis found a case where the condition fails.
`[implemented, stated-failure]` — the operation is stated to fail with a named error — a behaviour it has, and one this analysis did not settle as prevented.
`[violated]` on the card above and `[implemented, violated]` on a row below are one state;
likewise for the other one.

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name. Ids in the machine-managed sections below are assigned per run and are not stable references; cite the requirement's sentence.

### Requirements

#### main.main <!-- predictable:group -->

##### REQ-0001 [implemented, stated-failure]
Calling `main` can fail with the error "usage: perigeo --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--dangerously-skip-permissions] [--routes FILE]".

<!-- predictable:inferred -->

<!-- predictable:subject=main.main -->

- **Code locations:** [src/cli/main.ts:180-213](../../src/cli/main.ts#L180-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0001.md -->

##### REQ-0014 [implemented, stated-failure]
Calling `main` can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" — it delegates to `parseBudget`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.main -->

- **Code locations:** [src/cli/main.ts:180-213](../../src/cli/main.ts#L180-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0014.md -->

##### REQ-0015 [implemented, stated-failure]
Calling `main` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.main -->

- **Code locations:** [src/cli/main.ts:180-213](../../src/cli/main.ts#L180-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0015.md -->

##### REQ-0016 [implemented, stated-failure]
Calling `main` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.main -->

- **Code locations:** [src/cli/main.ts:180-213](../../src/cli/main.ts#L180-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0016.md -->

##### REQ-0017 [implemented, stated-failure]
Calling `main` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.main -->

- **Code locations:** [src/cli/main.ts:180-213](../../src/cli/main.ts#L180-L213)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0017.md -->

#### main.parseBudget <!-- predictable:group -->

##### REQ-0002 [implemented, stated-failure]
When `parseBudget` is called, if `the match equals null` then the call is rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:".

<!-- predictable:inferred -->

<!-- predictable:subject=main.parseBudget -->

- **Code locations:** [src/cli/main.ts:109-113](../../src/cli/main.ts#L109-L113)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0002.md -->

#### main.parsePermissionMode <!-- predictable:group -->

##### REQ-0003 [implemented, stated-failure]
Calling `parsePermissionMode` can fail with the error "--permission-mode expects one of".

<!-- predictable:inferred -->

<!-- predictable:subject=main.parsePermissionMode -->

- **Code locations:** [src/cli/main.ts:121-125](../../src/cli/main.ts#L121-L125)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0003.md -->

#### main.parsePositive <!-- predictable:group -->

##### REQ-0004 [implemented, stated-failure]
Calling `parsePositive` can fail with the error "--".

<!-- predictable:inferred -->

<!-- predictable:subject=main.parsePositive -->

- **Code locations:** [src/cli/main.ts:115-119](../../src/cli/main.ts#L115-L119)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0004.md -->

#### main.waitForStart <!-- predictable:group -->

##### REQ-0005 [implemented, stated-failure]
Calling `waitForStart` can fail with the error `run`.

<!-- predictable:inferred -->

<!-- predictable:subject=main.waitForStart -->

- **Code locations:** [src/cli/main.ts:82-87](../../src/cli/main.ts#L82-L87)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0005.md -->

#### main.__moduleInit__ <!-- predictable:group -->

##### REQ-0006 [implemented, stated-failure]
Calling `__moduleInit__` can be rejected with the error "usage: perigeo --version | run <file> [--foreground] [--args JSON] [--budget TOKENS] [CONFIG] | resume <runId> [--foreground] [--script PATH] [CONFIG] | watch <runId> | stop <runId> | runs | list
CONFIG: [--concurrency N] [--agent-timeout MINUTES] [--model MODEL] [--permission-mode MODE] [--disallowed-tools RULE]... [--setting-sources LIST] [--dangerously-skip-permissions] [--routes FILE]" — it delegates to `main`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.__moduleInit__ -->

- **Code locations:** [src/cli/main.ts:215-218](../../src/cli/main.ts#L215-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0006.md -->

##### REQ-0007 [implemented, stated-failure]
Calling `__moduleInit__` can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" — it delegates to `parseBudget`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.__moduleInit__ -->

- **Code locations:** [src/cli/main.ts:215-218](../../src/cli/main.ts#L215-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0007.md -->

##### REQ-0008 [implemented, stated-failure]
Calling `__moduleInit__` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.__moduleInit__ -->

- **Code locations:** [src/cli/main.ts:215-218](../../src/cli/main.ts#L215-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0008.md -->

##### REQ-0009 [implemented, stated-failure]
Calling `__moduleInit__` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.__moduleInit__ -->

- **Code locations:** [src/cli/main.ts:215-218](../../src/cli/main.ts#L215-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0009.md -->

##### REQ-0010 [implemented, stated-failure]
Calling `__moduleInit__` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.__moduleInit__ -->

- **Code locations:** [src/cli/main.ts:215-218](../../src/cli/main.ts#L215-L218)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0010.md -->

#### main.config <!-- predictable:group -->

##### REQ-0011 [implemented, stated-failure]
Calling `config` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.config -->

- **Code locations:** [src/cli/main.ts:127-135](../../src/cli/main.ts#L127-L135)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0011.md -->

##### REQ-0012 [implemented, stated-failure]
Calling `config` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.config -->

- **Code locations:** [src/cli/main.ts:127-135](../../src/cli/main.ts#L127-L135)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0012.md -->

#### main.detach <!-- predictable:group -->

##### REQ-0013 [implemented, stated-failure]
Calling `detach` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.detach -->

- **Code locations:** [src/cli/main.ts:97-107](../../src/cli/main.ts#L97-L107)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0013.md -->

#### main.resume <!-- predictable:group -->

##### REQ-0018 [implemented, stated-failure]
Calling `resume` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.resume -->

- **Code locations:** [src/cli/main.ts:159-178](../../src/cli/main.ts#L159-L178)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0018.md -->

##### REQ-0019 [implemented, stated-failure]
Calling `resume` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.resume -->

- **Code locations:** [src/cli/main.ts:159-178](../../src/cli/main.ts#L159-L178)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0019.md -->

##### REQ-0020 [implemented, stated-failure]
Calling `resume` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.resume -->

- **Code locations:** [src/cli/main.ts:159-178](../../src/cli/main.ts#L159-L178)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0020.md -->

#### main.run <!-- predictable:group -->

##### REQ-0021 [implemented, stated-failure]
Calling `run` can be rejected with the error "--budget expects a number of output tokens, optionally with a k suffix:" — it delegates to `parseBudget`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.run -->

- **Code locations:** [src/cli/main.ts:137-155](../../src/cli/main.ts#L137-L155)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0021.md -->

##### REQ-0022 [implemented, stated-failure]
Calling `run` can be rejected with the error "--" — it delegates to `parsePositive`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.run -->

- **Code locations:** [src/cli/main.ts:137-155](../../src/cli/main.ts#L137-L155)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0022.md -->

##### REQ-0023 [implemented, stated-failure]
Calling `run` can be rejected with the error "--permission-mode expects one of" — it delegates to `parsePermissionMode`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.run -->

- **Code locations:** [src/cli/main.ts:137-155](../../src/cli/main.ts#L137-L155)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0023.md -->

##### REQ-0024 [implemented, stated-failure]
Calling `run` can be rejected with the error "run" — it delegates to `waitForStart`, which enforces that precondition.

<!-- predictable:inferred -->

<!-- predictable:subject=main.run -->

- **Code locations:** [src/cli/main.ts:137-155](../../src/cli/main.ts#L137-L155)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/REQ-0024.md -->

### Behaviours

#### main.version <!-- predictable:group -->

##### BEH-0002 [implemented, violated]
`JSON.parse(…)` is assumed to be an object. The parsed text could be `null`, a list or a number. The request then fails instead of being rejected. Safe to rely on when the parse result's shape is checked before it is used as an object, or the failure is handled.

<!-- predictable:behaviour -->

<!-- predictable:subject=main.version -->

<!-- predictable:vc=site.payload-shape-assumed.JSON-parse---.8522f176 -->

- **Code locations:** [src/cli/main.ts:34-39](../../src/cli/main.ts#L34-L39)

<!-- predictable:code-locations=.predictable-code/specs/locations/SPEC-056/BEH-0002.md -->
