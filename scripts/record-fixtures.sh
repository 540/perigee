#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/test/fixtures/claude-cli"
mkdir -p "$out"

flags=(-p --output-format stream-json --verbose --no-session-persistence --permission-mode acceptEdits
  --disallowedTools Workflow ScheduleWakeup CronCreate CronDelete RemoteTrigger)

printf 'Responde exactamente: pong' \
  | claude "${flags[@]}" --model haiku \
  > "$out/text-success.jsonl"
echo "recorded $out/text-success.jsonl"

printf 'Responde exactamente: listo' \
  | claude "${flags[@]}" --model haiku \
  > "$out/text-listo.jsonl"
echo "recorded $out/text-listo.jsonl"

printf 'Devuelve ok=true' \
  | claude "${flags[@]}" --model haiku \
    --json-schema '{"type":"object","properties":{"ok":{"type":"boolean"}},"required":["ok"],"additionalProperties":false}' \
  > "$out/schema-success.jsonl"
echo "recorded $out/schema-success.jsonl"

printf 'Devuelve n=4' \
  | claude "${flags[@]}" --model haiku \
    --json-schema '{"type":"object","properties":{"n":{"type":"integer","minimum":5,"maximum":3}},"required":["n"],"additionalProperties":false}' \
  > "$out/schema-mismatch.jsonl"
echo "recorded $out/schema-mismatch.jsonl"

printf 'hola' \
  | claude "${flags[@]}" --model perigeo-unknown-model \
  > "$out/unknown-model.jsonl" || true
echo "recorded $out/unknown-model.jsonl"

printf 'Escribe un ensayo de 2000 palabras sobre la historia de los relojes.' \
  | claude "${flags[@]}" --model haiku \
  > "$out/interrupted.jsonl" &
pid=$!
until grep -q '"subtype":"init"' "$out/interrupted.jsonl" 2>/dev/null; do sleep 0.2; done
sleep 2
kill -TERM "$pid"
wait "$pid" || true
echo "recorded $out/interrupted.jsonl"
