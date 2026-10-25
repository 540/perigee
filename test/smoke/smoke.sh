#!/usr/bin/env sh
set -eu
export PERIGEO_HOME="$(mktemp -d)"
ran="$(node dist/cli/main.js run test/smoke/smoke.mjs --foreground)"
echo "$ran"
run_id="$(ls "$PERIGEO_HOME/runs")"
resumed="$(node dist/cli/main.js resume "$run_id")"
[ "$resumed" = "$ran" ] || { echo "smoke: resume devolvió '$resumed' en vez de '$ran'" >&2; exit 1; }
live="$(grep '"agent-end"' "$PERIGEO_HOME/runs/$run_id/journal.jsonl" | grep -v '"cached":true' | wc -l | tr -d ' ')"
[ "$live" = 8 ] || { echo "smoke: el resume lanzó agentes en vivo ($live agent-end sin caché en total, esperaba 8)" >&2; exit 1; }
echo "resume: 8 de 8 agentes desde la caché"
