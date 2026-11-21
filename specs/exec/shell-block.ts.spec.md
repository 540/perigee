---
predictable: spec
---
## Specification Details
- **ID:** SPEC-094
- **Name:** exec/shell-block.ts

### Description
<!-- predictable:module-summary=Shell-block finds the sh block of an agent prompt that an exec rule runs with no model. -->
**Areas:** Exec Backend

`shellBlock(prompt)` gives the body of the first fenced code block of the prompt whose info string starts with the word `sh` or `bash`, or `undefined`. Each line of the body loses the indentation of the opening fence, at most that number of spaces, and is otherwise intact. The fences follow CommonMark: three or more backticks or tildes, indented by at most three spaces; a backtick fence whose info string contains a backtick is not a fence; a closing fence uses the same character, at least as many times, and nothing after it but spaces; a block with no closing fence runs to the end of the prompt. A block of another language, or of no language, is skipped whole, also when it contains a sh fence. `shellBlock` never takes a command from the prose of the prompt.

`shell-block.ts` — Shell-block. No requirements recorded yet.

### Declarations

`shell-block` — Declares 2 functions:
- `closes`(`line`, `fence`) — internal, no requirement inferred
- `shellBlock`(`prompt`) — no requirement inferred
