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
[ "$resumed" = "run-end completed  $ran" ] || { echo "smoke: resume terminó con '$resumed' en vez de 'run-end completed  $ran'" >&2; exit 1; }
cached="$(grep '"agent-end"' "$journal" | grep -c '"cached":true')"
[ "$cached" = "$agents" ] || { echo "smoke: el resume sacó $cached de $agents agentes de la caché" >&2; exit 1; }
echo "resume: $ran, $cached de $agents agentes desde la caché"
agent_repo="$(mktemp -d)"
mkdir -p "$agent_repo/.claude/agents"
printf -- '---\nname: smoke-reader\ndescription: Lee ficheros\ntools: Read\n---\nResponde lo que te pidan.\n' > "$agent_repo/.claude/agents/smoke-reader.md"
typed="$(node dist/cli/main.js run test/smoke/agent-type.mjs --cwd "$agent_repo" --foreground)"
[ "$typed" = '{"word":"pong"}' ] || { echo "smoke: agent() con agentType y schema devolvió '$typed' en vez de {\"word\":\"pong\"}" >&2; exit 1; }
echo "agentType: $typed"
mkdir -p "$agent_repo/.perigee"
printf '%s\n' '{"smoke-routed":[{"match":{"label":"enrutado"},"backend":"codex-cli","model":"gpt-6-luna"}]}' > "$agent_repo/.perigee/routes.json"
routed="$(node dist/cli/main.js run test/smoke/routed.mjs --cwd "$agent_repo" --foreground)"
[ "$routed" = '{"word":"pong"}' ] || { echo "smoke: agent() enrutado a codex-cli devolvió '$routed' en vez de {\"word\":\"pong\"}" >&2; exit 1; }
routed_journal="$PERIGEE_HOME/runs/$(ls "$PERIGEE_HOME/runs" | grep '^smoke-routed-')/journal.jsonl"
grep '"agent-end"' "$routed_journal" | grep -q '"models":{"gpt-6-luna"' || { echo "smoke: el agente enrutado no corrió con codex-cli y gpt-6-luna: $(grep '"agent-end"' "$routed_journal")" >&2; exit 1; }
echo "routes.json: $routed con codex-cli y gpt-6-luna"
printf '%s\n' '{"smoke-exec":[{"match":{"label":"test:*"},"exec":true}]}' > "$agent_repo/.perigee/routes.json"
executed="$(node dist/cli/main.js run test/smoke/exec.mjs --cwd "$agent_repo" --foreground)"
[ "$executed" = '{"word":"pong"}' ] || { echo "smoke: agent() con regla exec devolvió '$executed' en vez de {\"word\":\"pong\"}" >&2; exit 1; }
exec_journal="$PERIGEE_HOME/runs/$(ls "$PERIGEE_HOME/runs" | grep '^smoke-exec-')/journal.jsonl"
grep '"agent-end"' "$exec_journal" | grep '"backend":"exec"' | grep -q '"outputTokens":0' || { echo "smoke: el agente exec no corrió con el backend exec y 0 tokens: $(grep '"agent-end"' "$exec_journal")" >&2; exit 1; }
echo "exec: $executed con el backend exec y 0 tokens"
