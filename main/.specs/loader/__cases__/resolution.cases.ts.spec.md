---
predictable: spec
---
## Specification Details
- **ID:** SPEC-127
- **Name:** loader/__cases__/resolution.cases.ts

### Description
`resolution.cases.ts` — Resolution. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `WorkflowResolutionCase` is `(typeof workflowResolution.cases)[number]`. No requirements recorded yet — 1 declaration was examined and no obligation was decided about it.
