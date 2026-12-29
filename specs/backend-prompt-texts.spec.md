---
predictable: spec
---
# Backend prompt texts

<!-- predictable:capability={"authors":["runner"],"backlog":false,"covers":["SKILL_NOTE","FORMAT_PROMPT","CONTINUE_PROMPT","STAY_IN_REPO"],"created":"","guidelines":[],"id":"SPEC-145","lastModified":"","lastVerified":"","proseDigest":"53d46771d7d9e993","relatedSpecs":[]} -->
**Areas:** Codex CLI Backend, Opencode CLI Backend

The fixed texts the codex-cli and opencode-cli backends add to what they send their CLI.

- SKILL_NOTE of codex-cli tells the agent it runs under Codex, which has no tool named Skill, and that when an instruction names the Skill tool, for example Skill(skill: "plugin:name"), it uses the Codex skill with that name instead and never stops because the Skill tool is missing. The codex backend's developer instructions are SKILL_NOTE alone when the request has no agentType, and SKILL_NOTE, a blank line and the agent definition's instructions when it has one.
- FORMAT_PROMPT of codex-cli is 'Return the result of the work above as one JSON object that matches the output schema. Do not run any more commands.' It is the prompt of the first format turn the codex backend runs after the work turn of a request with a schema.
- SKILL_NOTE of opencode-cli tells the agent it runs under opencode, whose skill tool is named skill, and that when an instruction names the Skill tool it calls the skill tool with the part of the name after the colon instead. The opencode backend puts it, then a blank line, before the prompt of a request with no agentType. For a request with one, it writes SKILL_NOTE, a blank line and the agent definition's instructions to a file agent.md in a new temporary directory, lists that file in the instructions of the config after any CLAUDE.md and .claude/CLAUDE.md of the working directory, declares the agent in the config with mode primary and no system text of its own, so opencode adds the definition to its own system prompt instead of replacing it, and removes the temporary directory when the run ends, whether it succeeded or failed.
- CONTINUE_PROMPT of opencode-cli says the provider interrupted the last step with a transient error and asks the agent to continue exactly where it stopped without redoing work already done. After a rate-limited attempt whose session can be resumed, the opencode backend sends it in that session in place of the original prompt.
- STAY_IN_REPO of opencode-cli is the permission rule { action: 'external_directory', resource: '*', effect: 'ask' }; it is the one entry of permissions in every config the opencode backend writes.
