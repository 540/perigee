---
predictable: spec
---
# Testing fakes

<!-- predictable:capability={"authors":["runner"],"backlog":false,"covers":["src/testing"],"created":"","guidelines":[],"id":"SPEC-131","lastModified":"","lastVerified":"","proseDigest":"d09a9daf1af0e55a","relatedSpecs":[]} -->
**Areas:** Testing Fakes

The helpers in src/testing let the tests run each backend against a fake binary, and prepare run directories, without the real CLIs.

- makeTempDir() makes a directory with mkdtemp under the OS temp dir with prefix "perigee-" and returns its realpath.
- fakeClaude(overrides = {}) returns { env, calls }. env is process.env without ANTHROPIC_API_KEY and ANTHROPIC_AUTH_TOKEN, with test/fake-claude prepended to PATH, FAKE_CLAUDE_RECORD set to calls.jsonl in a new temp dir, then the overrides. calls() parses each line of that record file as one call: argv, stdin, cwd, pid, apiKey, authToken, runPid; reading it throws when the record file does not exist.
- claudeFixture(name) is the path of test/fixtures/claude-cli/<name>; recordedEvents(name) parses each line of that fixture as JSON.
- fakeCodex(turns), fakeOpencode(turns) and fakeAgy(turns) write the turns as JSON to turns.json in a new temp dir and return { env, calls }: env is process.env plus FAKE_<CODEX|OPENCODE|AGY>_TURNS (the turns file) and FAKE_<CODEX|OPENCODE|AGY>_RECORD (calls.jsonl in the same dir). PATH is not changed: FAKE_CODEX, FAKE_OPENCODE and FAKE_AGY are the paths of the fake binaries test/fake-codex/codex, test/fake-opencode/opencode and test/fake-agy/agy. calls() parses each line of the record file as one call. For fakeAgy a missing record file gives no calls and blank lines are skipped; for fakeCodex and fakeOpencode reading a missing record file throws.
- codexTurn(threadId, message, usage = CODEX_USAGE, tools = []) builds codex events: thread.started with the thread id, turn.started, one item.completed per tool type (ids item_1, item_2, ...), an item.completed agent_message with the text (id item_0), and turn.completed with the usage. CODEX_USAGE is 10 input tokens, 0 cached, 0 cache-write, 2 output.
- opencodeTurn(sessionId, text, tokens = {input 10, output 2, reasoning 0, cache read 0 write 0}, cost = 0) builds step_start, text and step_finish (reason stop, cost, tokens) events for that session.
- recordedTurn(name, exitCode = 0) in fake-opencode reads test/fixtures/opencode-cli/<name>.jsonl as lines; in fake-agy it reads test/fixtures/antigravity-cli/<name>.jsonl as lines and also <name>.stderr as stderr when that file exists. Both return the turn with that exit code.
- withoutGit(env) is env without every variable whose name starts with GIT_. git(cwd, ...args) runs git synchronously in cwd with user.name=t, user.email=t@t and core.hooksPath=/dev/null, in withoutGit(process.env), and returns its stdout as text.
- prepareRun(stateDir, {runId, pid, events, workflow='wf', repo='/repo', startedAt='2026-10-25T10:00:00.000Z'}) creates <stateDir>/runs/<runId>, writes run.json there with runId, workflow, repo, pid and startedAt, and journal.jsonl with one line per event, each given seq (1-based) and at=startedAt before the event's own fields, ending with a newline; it returns the run directory. deadPid() returns the pid of a node process that has already exited. MAIN is the path of src/cli/main.ts.
