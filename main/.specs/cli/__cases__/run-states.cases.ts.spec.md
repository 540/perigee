---
predictable: spec
---
## Specification Details
- **ID:** SPEC-149
- **Name:** cli/__cases__/run-states.cases.ts

### Description
`run-states.cases.ts` — Run-states. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `RunStatesCase` is `(typeof runStates.cases)[number]`. No requirements recorded yet — 1 declaration was examined and no obligation was decided about it.
