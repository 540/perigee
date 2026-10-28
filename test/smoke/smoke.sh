#!/usr/bin/env sh
set -eu
export PERIGEO_HOME="$(mktemp -d)"
export ANTHROPIC_API_KEY=sk-ant-perigeo-smoke-invalid
echo '{"backends":{"claude-cli":{"model":"haiku","concurrency":2}},"agentTimeoutMinutes":10}' > "$PERIGEO_HOME/config.json"
node test/smoke/run-smoke.mjs
node test/smoke/run-stop.mjs
ran="$(node dist/cli/main.js run test/smoke/resume.mjs --foreground)"
run_id="$(ls "$PERIGEO_HOME/runs" | grep '^smoke-resume-')"
journal="$PERIGEO_HOME/runs/$run_id/journal.jsonl"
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
