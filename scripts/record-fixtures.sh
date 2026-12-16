#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/test/fixtures/claude-cli"
mkdir -p "$out"

flags=(-p --output-format stream-json --verbose --no-session-persistence --permission-mode acceptEdits
  --disallowedTools Workflow ScheduleWakeup CronCreate CronDelete RemoteTrigger)

# With no login and with an invalid key, claude fails before it calls the model, and the model that does not exist makes
# sure it spends no tokens even if it found a login. Each recording starts with an empty environment (no
# ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN, CLAUDE_CODE_OAUTH_TOKEN or anything inherited) and with HOME and
# CLAUDE_CONFIG_DIR in a temporary directory, so it does not read ~/.claude. The init is cleaned like the one of the
# other recordings: cwd /srv/repo and none of the lists of the machine. not-logged-in-auto-disabled asks for auto with
# auto mode disabled in its settings, so claude starts in default and fails later for the login.
# `record-fixtures.sh auth` records only these three.
# The temporary directory goes away on every exit, also when a recording fails. env -i drops TMPDIR, and without one
# claude leaves its socket under /tmp, so each recording gets its own TMPDIR inside it.
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

record_unauthenticated() {
  local name=$1 settings=$2 mode=$3
  shift 3
  local home
  home="$(cd "$(mktemp -d "$work/home.XXXXXX")" && pwd -P)"
  mkdir -p "$home/config" "$home/repo" "$home/tmp"
  printf '%s' "$settings" > "$home/config/settings.json"
  (cd "$home/repo" && printf 'hola' \
    | env -i PATH="$PATH" HOME="$home" TMPDIR="$home/tmp/" CLAUDE_CONFIG_DIR="$home/config" "$@" \
      claude "${flags[@]}" --permission-mode "$mode" --model perigee-unknown-model) > "$home/out.jsonl" || true
  node -e '
    const [from, to, home] = process.argv.slice(1)
    const fs = require("node:fs")
    const lines = fs.readFileSync(from, "utf8").trim().split("\n").map((line) => {
      const event = JSON.parse(line)
      if (event.type === "system" && event.subtype === "init")
        Object.assign(event, { cwd: "/srv/repo", original_cwd: "/srv/repo", slash_commands: [], agents: [], skills: [],
          plugins: [], memory_paths: {} })
      return JSON.stringify(event).replaceAll(`${home}/repo`, "/srv/repo").replaceAll(home, "/srv/home")
    })
    fs.writeFileSync(to, lines.join("\n") + "\n")
  ' "$home/out.jsonl" "$out/$name.jsonl" "$home"
  echo "recorded $out/$name.jsonl"
}

# The other fixtures, recorded below with the claude of the machine, keep their init as claude wrote it: the script
# does not sanitise them (cwd, plugins, skills…), so each one was cleaned by hand before its commit.
record_auth() {
  record_unauthenticated not-logged-in '{}' acceptEdits
  record_unauthenticated invalid-api-key '{}' acceptEdits ANTHROPIC_API_KEY=sk-ant-api03-invalid
  record_unauthenticated not-logged-in-auto-disabled '{"permissions":{"disableAutoMode":"disable"}}' auto
}

if [ "${1:-}" = auth ]; then
  record_auth
  exit 0
fi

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
  | claude "${flags[@]}" --model perigee-unknown-model \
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

record_auth
