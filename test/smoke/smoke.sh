#!/usr/bin/env sh
set -eu
export PERIGEE_HOME="$(mktemp -d)"
export ANTHROPIC_API_KEY=sk-ant-perigee-smoke-invalid
echo '{"backends":{"claude-cli":{"model":"haiku","concurrency":2}},"agentTimeoutMinutes":10}' > "$PERIGEE_HOME/config.json"
node test/smoke/run-smoke.mjs
node test/smoke/run-stop.mjs
ran="$(node dist/cli/main.js run test/smoke/resume.mjs --foreground)"
run_id="$(ls "$PERIGEE_HOME/runs" | grep '^smoke-resume-')"
journal="$PERIGEE_HOME/runs/$run_id/journal.jsonl"
agents="$(grep -c '"agent-end"' "$journal")"
resumed="$(node dist/cli/main.js resume "$run_id" | tail -n 1)"
[ "$resumed" = "run-end completed  $ran" ] || { echo "smoke: resume ended with '$resumed' instead of 'run-end completed  $ran'" >&2; exit 1; }
cached="$(grep '"agent-end"' "$journal" | grep -c '"cached":true')"
[ "$cached" = "$agents" ] || { echo "smoke: resume took $cached of $agents agents from the cache" >&2; exit 1; }
echo "resume: $ran, $cached of $agents agents from the cache"
agent_repo="$(mktemp -d)"
mkdir -p "$agent_repo/.claude/agents"
printf -- '---\nname: smoke-reader\ndescription: Reads files\ntools: Read\n---\nAnswer what you are asked.\n' > "$agent_repo/.claude/agents/smoke-reader.md"
typed="$(node dist/cli/main.js run test/smoke/agent-type.mjs --cwd "$agent_repo" --foreground)"
[ "$typed" = '{"word":"pong"}' ] || { echo "smoke: agent() with agentType and schema returned '$typed' instead of {\"word\":\"pong\"}" >&2; exit 1; }
echo "agentType: $typed"
mkdir -p "$agent_repo/.perigee"
printf '%s\n' '{"smoke-routed":[{"match":{"label":"routed"},"backend":"codex-cli","model":"gpt-6-luna"}]}' > "$agent_repo/.perigee/routes.json"
routed="$(node dist/cli/main.js run test/smoke/routed.mjs --cwd "$agent_repo" --foreground)"
[ "$routed" = '{"word":"pong"}' ] || { echo "smoke: agent() routed to codex-cli returned '$routed' instead of {\"word\":\"pong\"}" >&2; exit 1; }
routed_journal="$PERIGEE_HOME/runs/$(ls "$PERIGEE_HOME/runs" | grep '^smoke-routed-')/journal.jsonl"
grep '"agent-end"' "$routed_journal" | grep -q '"models":{"gpt-6-luna"' || { echo "smoke: the routed agent did not run with codex-cli and gpt-6-luna: $(grep '"agent-end"' "$routed_journal")" >&2; exit 1; }
echo "routes.json: $routed with codex-cli and gpt-6-luna"
printf '%s\n' '{"smoke-exec":[{"match":{"label":"test:*"},"exec":true}]}' > "$agent_repo/.perigee/routes.json"
executed="$(node dist/cli/main.js run test/smoke/exec.mjs --cwd "$agent_repo" --foreground)"
[ "$executed" = '{"word":"pong"}' ] || { echo "smoke: agent() with an exec rule returned '$executed' instead of {\"word\":\"pong\"}" >&2; exit 1; }
exec_journal="$PERIGEE_HOME/runs/$(ls "$PERIGEE_HOME/runs" | grep '^smoke-exec-')/journal.jsonl"
grep '"agent-end"' "$exec_journal" | grep '"backend":"exec"' | grep -q '"outputTokens":0' || { echo "smoke: the exec agent did not run with the exec backend and 0 tokens: $(grep '"agent-end"' "$exec_journal")" >&2; exit 1; }
echo "exec: $executed with the exec backend and 0 tokens"
