# Claude Code workflows: a feature guide

Source: the official reference of the engine (the `workflow-authoring` skill and the description of the `Workflow` tool). The examples are generic.

What that documentation does not cover (undocumented features of the engine) is not here. Perigee runs these same scripts: every difference with the `Workflow` tool is marked "With Perigee".

## 1. What a workflow is

A **plain JavaScript** script (not TypeScript) that orchestrates subagents. You start it with the `Workflow` tool and it runs in the background. The control flow (loops, conditions, retries, aborting) is decided by **the code**, not by a model: the order and the decisions are deterministic.

The script has no access to files, git or Node. **Everything that touches the real world is done by an agent**: in a workflow that implements a ticket, even creating the branch or committing is an `agent()`.

## 2. `meta`: the required header

```js
export const meta = {
  name: 'implement',
  description: '…',        // shown in the permission dialog
  whenToUse: '…',          // shown in the list of workflows; a good place to document the args
  phases: [{ title: 'Analyze' }, { title: 'Implement' }, …],
}
```

- It has to be a **pure literal**: no variables, no calls, no spreads and no `${}`.
- Required: `name` and `description`. Optional: `whenToUse` and `phases`.
- The titles in `phases` must match those of `phase()` **exactly**. A call to `phase()` with no entry in `meta` creates its own group.
- A phase can declare a `model` if it uses a different one.

## 3. Phases and narration: `phase()` and `log()`

- `phase('Review')` only **groups visually** the agents started after it. It creates no barrier and synchronizes nothing.
- `log('…')` writes a line of narration you can see in the progress view. Use it to explain each decision of the script (`'Preflight passed'`, `'Round cap reached'`).
- Inside `parallel()` or `pipeline()`, pass `{ phase: 'X' }` to each `agent()` instead of calling `phase()`: it is global state, and concurrent agents can end up in the wrong group. The simplest thing is to pass `phase:` in every call.

## 4. `agent()`: the main piece

```js
const res = await agent(prompt, {
  label: 'analyze DEMO-1234',   // the visible name, and the key in the journal
  phase: 'Analyze',
  schema: ANALYSIS_SCHEMA,     // structured, validated output
  model: 'opus', effort: 'medium',
  agentType: 'code-reader',    // a custom subagent (.claude/agents/*.md)
  isolation: 'worktree',       // its own git worktree (Perigee does not support it: see section 10)
})
```

- **Without a `schema`** it returns the final text of the agent as a string.
- **With a `schema`** the agent has to call a `StructuredOutput` tool. If the output does not validate, it retries. It returns an object that is already validated.
- It returns **`null`** if the user skips the agent or if it dies from an API error after the retries. Always handle that case.
- Subagents get the same `CLAUDE.md` files as the session, except for some built-in types such as `Explore` and `Plan`. They can use the MCP servers of the session through ToolSearch.
- `model` and `effort` (`low`, `medium`, `high`, `xhigh`, `max`): when you leave them out, they inherit those of the session.
- With Perigee, a routes file (`.perigee/routes.json` or `~/.perigee/routes.json`) can send an `agent()` to another backend, change its model, or run the `sh` block of its prompt with no model (`"exec": true`), by its `label`, its `phase`, its `model` or its `agentType`, without touching the script (see the README). The `Workflow` tool of Claude Code ignores that file.

### `agentType`

It names a custom subagent in `.claude/agents/`: for example, a `code-reader` that only reads, or a `changelog-writer` that only writes the release notes. Each role has its own system prompt and its own tools; the script only gives it the task at hand. It works together with `schema`.

### Model and effort by tiers

A useful pattern is to name a few tiers and pick one in each call:

```js
const TIERS = {
  mechanical: { model: 'sonnet', effort: 'low' },
  standard: { model: 'sonnet', effort: 'medium' },
  deep: { model: 'opus', effort: 'medium' },
}
const tier = (name) => ({ model: args.model || TIERS[name].model, effort: args.effort || TIERS[name].effort })
agent(prompt, { …, ...tier('deep') })
```

The cost of a run no longer depends on the model of the session that starts it. `args.model` and `args.effort` move every tier up or down at once.

## 5. Schemas (JSON Schema)

They are the **contract between phases**. They do three jobs:

1. **Shape the output**: `required`, types and `additionalProperties: false`.
2. **Work as a mini prompt**: the `description` of each field is an instruction. In an analysis schema, the description of `blockingQuestions` can say that only real dead ends count and that everything else is an assumption.
3. **Allow decisions in code**: `if (analysis.blockingQuestions.length) throw …`, `if (review.score < MIN_SCORE) …`.

Rules: the root has to be `{ type: 'object', properties }` and `required` has to be a subset of `properties`. A schema that cannot be satisfied throws an error in `agent()`.

When other programs read the output of a workflow, its schemas work as a public API. A contract test can check that they keep the fields those programs read.

## 6. Concurrency

### `parallel(thunks)`: a barrier

```js
const [a, b] = await parallel([() => agent(…), () => agent(…)])
```

- It waits until **all of them** finish.
- It never rejects: a thunk that fails gives `null`, so filter with `.filter(Boolean)`.
- Use it only when you need **all the results together**: to deduplicate, to decide with the whole set, to leave early if there is nothing.

### `pipeline(items, stage1, stage2, …)`: the default mode

- Each item goes through the stages **on its own, with no barrier**. Item A can be in stage 3 while item B is still in stage 1.
- Each stage gets `(prevResult, originalItem, index)`.
- If a stage throws, that item becomes `null` and skips the rest of the stages.
- Transformations such as flattening or filtering go inside a stage; they are no reason for a barrier.

### Promises without `await`: background work

```js
const planReviewPromise = agent(…review of the plan…)   // no await
// … the next phases run in the meantime …
const planReview = await planReviewPromise              // right before you use the result
```

It also works for getting a slow resource ready, such as a test environment, while other agents work. The prompts have to limit what each concurrent agent may touch. The prompt of a plan review can say: "edit only the plan file, no git command that writes".

### Nested composition

A `parallel` can have branches that chain another `parallel`. For example, a review round with two branches:

- A review that **chains** a `parallel` with one agent per finding.
- The mechanical checks (types, lint and tests).

The barrier is justified when the result of the round needs everything at once.

### Limits

- In the `Workflow` tool, at most min(16, CPUs − 2) agents at once per workflow; the rest wait in a queue.
- 1000 agents in total per run.
- 4096 items per call to `parallel` or `pipeline`.
- With Perigee, the maximum does not depend on the CPUs: `maxConcurrency` limits all the agents together (16 by default) and each backend has its own `concurrency` (6 by default). `--concurrency` changes the one of the backends, and `config.json` changes both.

## 7. Deterministic control flow

| Pattern | Example |
|---|---|
| Fail early with a cause | `throw new Error(…)` if an argument is missing, if the analysis leaves blocking questions or if a preflight check fails |
| One-off retry | if `agent()` returns `null`, retry **once** with the same label |
| Bounded loop | `while (round < MAX_ROUNDS)`: review → fix → verify |
| Numeric gate | leave the loop only when the score of the review reaches a minimum |
| Detect that it does not converge | compare the defects of a round with those of the one before, and stop if they are the same |
| Deduplicate in code | one key per finding (`file + '\|' + title`) and a `Map`: deduplication is JS, not an agent |
| Decreasing cost | the mechanical checks run only in the first round |
| Checkpoints | commit after each green round, so no work is lost if the run is cut |
| Always release resources | `try { … } finally { … }` with an agent that releases what another one reserved |
| Nothing is lost in silence | if the agent that judges a finding dies, the finding stays as a doubt and shows up in the result |

## 8. `args`: parameters

`args` arrives as it is, as a global variable; arrays and objects are passed as real JSON, not as a string. It is a good idea to normalize it at the start of the script, so it also accepts a JSON string, and to give each field its default.

With options such as `baseBranch` or `skipPr`, the same script works for running it by hand, for an orchestrator and for benchmarks. With Perigee, `args` is the JSON of `--args`.

## 9. `return`: the result

What the script returns is what its caller gets. Return an object with what the caller needs to decide: what was done, what was left in doubt and which phase did not run. That way an orchestrator can tell "the PR phase did not run" from "the work was lost".

## 10. Other features

- **`isolation: 'worktree'`**: a worktree of its own for each agent, removed automatically if nothing changes. Use it only when several agents **edit in parallel**; it is expensive. With Perigee: not supported yet, and `agent()` throws an error.
- **`workflow(name | { scriptPath }, args)`**: runs another workflow as a step and returns its result. One level of nesting only; it shares limits, agent counter, cancellation and budget with the parent. With Perigee: not supported yet, and the call throws an error.
- **`budget`**: `budget.total`, `spent()` and `remaining()`, from a directive such as "+500k". It is a **hard** cap: once it is reached, `agent()` throws. With a null `budget.total`, `remaining()` is `Infinity`, so loops must check `budget.total`. With Perigee, `--budget` sets the total.

## 11. Resume and reproducibility

- You start it again with `{ scriptPath, resumeFromRunId }`. The `agent()` calls at the start that have not changed return their cached result at once; from the first changed one on, it runs live. Same script and same args: 100% cache.
- That is why **`Date.now()`, `Math.random()` and `new Date()` with no arguments are forbidden**. Pass timestamps through `args`; get variety by changing the prompt or the label by index.
- `journal.jsonl`, in the transcript directory, keeps what each agent returned. The labels identify the entries: keep them stable if other programs read them. With no journal, there are the `agent-<id>.jsonl` files.
- With Perigee, you resume with `perigee resume <runId>`, and the journal is in `~/.perigee/runs/<runId>/journal.jsonl`.

## 12. Day to day

- **Saved workflows**: a script in `.claude/workflows/` is registered and you start it by name: `Workflow({ name: 'implement', args: { ticketId: 'DEMO-1234' } })`. There are built-in workflows too.
- **Iterating**: each run saves the script in the session directory. Edit that file and start it again with `{ scriptPath }`.
- **Stopping**: `TaskStop`. Stop the previous run before you resume.
- **Watching the progress**: `/workflows` shows the live tree of phases, agents and `log()` lines.
- **Opt-in**: Claude only starts a workflow if the user asks for it, if they write `ultracode`, or if a skill or command tells it to. With **ultracode** on, Claude uses workflows by default for any substantial task.
- **Suggested size**: the "Dynamic workflow size" setting in `/config`. *Medium* by default: fewer than 10 agents per workflow. It is a guideline; the hard limit is 1000 agents.
- **MCP with no interactive session**: servers that log in interactively (the claude.ai ones) can be missing in runs with no interface, such as cron or scheduled routines.
- **With Perigee**, you work with commands: `perigee run <name or path>` starts a run, `perigee watch <runId>` shows the progress, `perigee stop <runId>` stops it and `perigee runs` lists the runs. The opt-in, `ultracode` and the suggested size belong to Claude Code and do not apply.

## 13. Documented quality patterns

- **Adversarial verification**: N skeptics try to **refute** each finding; it is dropped if most of them refute it.
- **Verification from different angles**: one angle per verifier (correctness, security, reproducibility) instead of N equal ones.
- **Panel of judges**: N independent proposals, judges that score them, and a synthesis built from the best one, with ideas grafted from the others.
- **Loop until dry**: search until K rounds in a row find nothing new, deduplicating against everything seen, not only against what was confirmed.
- **Multi-angle search**: searchers in parallel, each from a different angle.
- **Completeness critic**: a final agent that asks what is missing; what it finds is the next round.
- **No silent cuts**: if you limit the coverage (top-N, sampling, no retries), say so with `log()`.

A variant of adversarial verification is to judge each finding in parallel, with one agent per finding, and to ask for a concrete reason before dropping the most delicate ones.

## Summary

The script is the deterministic conductor; the agents are the only ones with hands; the schemas are the contracts between them; `parallel`, `pipeline` and loose promises decide what overlaps; `args`, `return` and the journal make it a piece other orchestrators can compose.
