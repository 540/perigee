---
predictable: spec
---
## Specification Details
- **ID:** SPEC-140
- **Name:** loader/__cases__/load-errors.cases.ts

### Description
`load-errors.cases.ts` — Load-errors. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `LoadErrorsCase` is `(typeof loadErrors.cases)[number]`. No requirements recorded yet — 1 declaration was examined and no obligation was decided about it.
