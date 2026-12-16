---
predictable: spec
---
## Specification Details
- **ID:** SPEC-121
- **Name:** cli/__cases__/run-output.cases.ts

### Description
`run-output.cases.ts` — Run-output. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `RunOutputCase` is `(typeof runOutput.cases)[number]`. No requirements recorded yet — 1 declaration was examined and no obligation was decided about it.
