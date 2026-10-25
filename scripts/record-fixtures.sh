#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/test/fixtures/claude-cli"
mkdir -p "$out"

printf 'Responde exactamente: pong' \
  | claude -p --output-format stream-json --verbose --model haiku --no-session-persistence \
  > "$out/text-success.jsonl"

echo "recorded $out/text-success.jsonl"
