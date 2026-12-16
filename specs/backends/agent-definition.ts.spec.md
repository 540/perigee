---
predictable: spec
---
## Specification Details
- **ID:** SPEC-069
- **Name:** backends/agent-definition.ts

### Description
<!-- predictable:module-summary=Defines the schema and types for describing an agent's role, instructions, and permissions within a workflow run, used by the various CLI backends to construct their respective agent invocations. -->
**Areas:** Agent Definitions

agent-definition.ts reads the Claude Code agent file of an agent type so the backends can use its instructions and tools.

- The file of an agent type: for 'plugin:name', <installPath>/agents/<name>.md of each installed plugin called plugin (installedPlugins of the repo); otherwise <cwd>/.claude/agents/<name>.md, then <claudeConfigDir()>/agents/<name>.md (CLAUDE_CONFIG_DIR, or ~/.claude). The first of those that exists is read as UTF-8; when none exists there is no agent.
- The file is split into lines on LF or CRLF. Its first line, trimmed, must be '---', and a later line, trimmed, must be '---' (the first such line closes the frontmatter); otherwise there is no agent.
- Frontmatter: each line 'key: value' (key starts with a letter, then letters, digits, _ or -) sets that field to the value; a key with an empty value starts a list, and each following indented '- item' line adds the trimmed item to it. Other lines are ignored. A tools or disallowedTools field written as a string is read as a list: a value wrapped in [ and ] (a YAML flow sequence) loses its brackets, the rest is split on commas, each name is trimmed and loses one pair of matching single or double quotes around it, and empty names are dropped.
- The prompt is every line after the closing '---', joined with LF and trimmed.
- agentInstructions(agentType, cwd) returns that prompt, or undefined when there is no agent.
- agentsWithStructuredOutput(agentType, cwd) returns undefined when there is no agent, when the frontmatter has no tools list, or when tools already lists StructuredOutput. Otherwise it returns the JSON text of { [agentType]: { ...every field except name, tools: the tools plus StructuredOutput, prompt } }, the value the claude-cli backend passes to --agents.

### Declarations

`agent-definition` — Declares 6 functions:
- `agentFiles`(`agentType`, `cwd`) — internal, no requirement inferred
- `parseFrontmatter`(`lines`) — internal, no requirement inferred
- `parseAgent`(`text`) — internal, no requirement inferred
- `readAgent`(`agentType`, `cwd`) — internal, no requirement inferred
- `agentInstructions`(`agentType`, `cwd`) — no requirement inferred
- `agentsWithStructuredOutput`(`agentType`, `cwd`) — no requirement inferred

### Notation

On the cards: `internal` — nothing outside this file can reach the operation (a `private` member, or a declaration the module does not export), so a requirement here is not addressed to anybody outside it. `no requirement inferred` — no requirement on this page is about the operation. Either nothing was decided about it, or what was decided is not addressed to a caller (see `internal`); neither means nothing is needed. Where the analysis could not finish, the description above says so by name.
