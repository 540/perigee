---
predictable: spec
---
## Specification Details
- **ID:** SPEC-144
- **Name:** runtime/__cases__/failure-policy.cases.ts

### Description
`failure-policy.cases.ts` — Failure-policy. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `FailurePolicyCase` is `(typeof failurePolicy.cases)[number]`. No requirements recorded yet — 1 declaration was examined and no obligation was decided about it.
