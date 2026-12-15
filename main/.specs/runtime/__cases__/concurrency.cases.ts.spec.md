---
predictable: spec
---
## Specification Details
- **ID:** SPEC-129
- **Name:** runtime/__cases__/concurrency.cases.ts

### Description
`concurrency.cases.ts` — Concurrency. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `ParallelResultsCase` is `(typeof parallelResults.cases)[number]`, `PipelineItemsCase` is `(typeof pipelineItems.cases)[number]`, `InFlightLimitsCase` is `(typeof inFlightLimits.cases)[number]` and `HardCapsCase` is `(typeof hardCaps.cases)[number]`. No requirements recorded yet — 4 declarations were examined and no obligation was decided about them.
