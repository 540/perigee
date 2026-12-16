---
predictable: spec
---
## Specification Details
- **ID:** SPEC-138
- **Name:** journal/__cases__/journal.cases.ts

### Description
`journal.cases.ts` — Journal. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `RunDirFilesCase` is `(typeof runDirFiles.cases)[number]` and `JournalEventsCase` is `(typeof journalEvents.cases)[number]`. No requirements recorded yet — 2 declarations were examined and no obligation was decided about them.
