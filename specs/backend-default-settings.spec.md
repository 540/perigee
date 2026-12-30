---
predictable: spec
---
# Backend default settings

<!-- predictable:capability={"authors":["runner"],"backlog":false,"covers":["BACKEND_NAMES","PERMISSION_MODES","CLAUDE_CLI_DEFAULTS","SETTING_SOURCES","CODEX_CLI_DEFAULTS","OPENCODE_CLI_DEFAULTS","ANTIGRAVITY_CLI_DEFAULTS","AGY_MODES","FORMAT_ATTEMPTS","RATE_LIMIT_ATTEMPTS","NO_TOKENS"],"created":"","guidelines":[],"id":"SPEC-132","lastModified":"","lastVerified":"","proseDigest":"8dd5d5061181c347","relatedSpecs":[]} -->
**Areas:** Backends

The constants that name the backends and give each backend's settings when config.json says nothing.

- BACKEND_NAMES lists the four backends: claude-cli, codex-cli, opencode-cli and antigravity-cli.
- CLAUDE_CLI_DEFAULTS: binary claude, auth subscription, concurrency 6, permissionMode acceptEdits, disallowedTools Workflow, ScheduleWakeup, CronCreate, CronDelete and RemoteTrigger, settingSources null, language null. SETTING_SOURCES lists user, project and local. PERMISSION_MODES lists acceptEdits, auto, manual, dontAsk and plan.
- CODEX_CLI_DEFAULTS: binary codex, concurrency 6, sandbox workspace-write, formatTimeoutSeconds 300, language null. FORMAT_ATTEMPTS of the codex backend is 3.
- OPENCODE_CLI_DEFAULTS: binary opencode, concurrency 6, autoApprove false, variants low to low, medium to medium, and high, xhigh and max to high, language null. FORMAT_ATTEMPTS of the opencode backend is 3 and RATE_LIMIT_ATTEMPTS is 6.
- ANTIGRAVITY_CLI_DEFAULTS: binary agy, concurrency 6, mode accept-edits, skipPermissions false, language null. AGY_MODES lists accept-edits, auto and plan.
- NO_TOKENS is a token usage with inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens and costUsd all 0.
