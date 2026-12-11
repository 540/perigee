---
predictable: spec
---
## Specification Details
- **ID:** SPEC-093
- **Name:** backends/structured-output.ts

### Description
<!-- predictable:module-summary=Structured-output holds the one validator that every backend uses to check the structured output of an agent against the schema of the call. -->
**Areas:** Backends

`schemaProblem(schema, value)` validates `value` against `schema` with a new Ajv instance for each call (`strict: false`, `validateFormats: false`), so two schemas with the same `$id` never collide, and gives `undefined` when it matches, else the Ajv error text. The `claude-cli`, `codex-cli`, `opencode-cli`, `antigravity-cli` and `exec` backends all use it.

`structured-output.ts` — Structured-output. No requirements recorded yet.

### Declarations

`structured-output` — Declares 1 function: `schemaProblem`(`schema`, `value`).
