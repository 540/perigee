---
predictable: spec
---
# Class constructors

<!-- predictable:capability={"authors":["runner"],"backlog":false,"covers":["AntigravityCliBackend.constructor","BackendError.constructor","ClaudeCliBackend.constructor","CodexCliBackend.constructor","FakeBackend.constructor","FakeBackend.maxInFlight","OpencodeCliBackend.constructor","ExecBackend.constructor","RunDirectory.constructor","RunError.constructor","Semaphore.constructor"],"created":"","guidelines":[],"id":"SPEC-146","lastModified":"","lastVerified":"","proseDigest":"5c8507c010147892","relatedSpecs":[]} -->
**Areas:** Agent Definitions, Run Directory

What the constructors of perigee's backends, errors and runtime helpers set up.

- ClaudeCliBackend, CodexCliBackend, OpencodeCliBackend and AntigravityCliBackend each take their settings, defaulting to CLAUDE_CLI_DEFAULTS, CODEX_CLI_DEFAULTS, OPENCODE_CLI_DEFAULTS and ANTIGRAVITY_CLI_DEFAULTS, keep them, and set maxConcurrency to the settings' concurrency. Their names are claude-cli, codex-cli, opencode-cli and antigravity-cli.
- ExecBackend takes the name of its rule, which starts the message of the error it throws when the prompt has no fenced sh or bash block; its name is exec and its maxConcurrency is positive infinity.
- FakeBackend takes a responder and options name (default 'fake'), maxConcurrency (default 6) and outputTokens (default 0 for every request). It records every request it runs in requests, and maxInFlight is the largest number of its runs that were in flight at once (0 before any run).
- BackendError takes a reason, a message and details (default none). Its name is BackendError, and its details are the given details with failureReason kept when given, otherwise the agent failure reason of the backend reason: error gives unclassified, and schema-mismatch, timeout, usage-limit, spawn-failed and cancelled give the reason of the same name.
- RunError takes a reason and a message and keeps the reason; its name stays Error.
- RunDirectory takes a path and the last journal sequence number (default 0), creates <path>/agents (and the path) if missing, and numbers the next journal event one above that sequence number.
- Semaphore takes the number of tasks it lets run at once; run(task) waits while that many are running, and when a task ends it hands its slot to the longest waiting task, if any.
