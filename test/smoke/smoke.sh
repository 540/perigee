#!/usr/bin/env sh
set -eu
export PERIGEO_HOME="$(mktemp -d)"
ran="$(node dist/cli/main.js run test/smoke/smoke.mjs --foreground --budget 20k)"
echo "$ran"
run_id="$(ls "$PERIGEO_HOME/runs")"
journal="$PERIGEO_HOME/runs/$run_id/journal.jsonl"
agents="$(grep -c '"agent-end"' "$journal")"
resumed="$(node dist/cli/main.js resume "$run_id")"
[ "$resumed" = "$ran" ] || { echo "smoke: resume devolvió '$resumed' en vez de '$ran'" >&2; exit 1; }
cached="$(grep '"agent-end"' "$journal" | grep -c '"cached":true')"
[ "$cached" = "$agents" ] || { echo "smoke: el resume sacó $cached de $agents agentes de la caché" >&2; exit 1; }
echo "resume: $cached de $agents agentes desde la caché"
