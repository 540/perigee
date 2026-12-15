---
predictable: spec
---
## Specification Details
- **ID:** SPEC-123
- **Name:** config/__cases__/config.cases.ts

### Description
`config.cases.ts` — Config. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `BackendConcurrencyCase` is `(typeof backendConcurrency.cases)[number]`, `AgentTimeoutCase` is `(typeof agentTimeout.cases)[number]`, `PermissionModeCase` is `(typeof permissionMode.cases)[number]` and `ConfigErrorsCase` is `(typeof configErrors.cases)[number]`. No requirements recorded yet — 4 declarations were examined and no obligation was decided about them.
