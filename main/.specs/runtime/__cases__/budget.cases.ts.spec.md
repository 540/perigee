---
predictable: spec
---
## Specification Details
- **ID:** SPEC-155
- **Name:** runtime/__cases__/budget.cases.ts

### Description
`budget.cases.ts` — Budget. This project's call graph records DIRECT calls only, so a function passed to a container, destructured into an exported binding, or reached through a dynamic lookup is not one it can see. Within that limit it records no call to this module. `BudgetLimitCase` is `(typeof budgetLimit.cases)[number]` and `BudgetFlagCase` is `(typeof budgetFlag.cases)[number]`. No requirements recorded yet — 2 declarations were examined and no obligation was decided about them.
