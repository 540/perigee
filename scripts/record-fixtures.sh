#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/test/fixtures/claude-cli"
mkdir -p "$out"

flags=(-p --output-format stream-json --verbose --no-session-persistence --permission-mode acceptEdits
  --disallowedTools Workflow ScheduleWakeup CronCreate CronDelete RemoteTrigger)

# Sin sesión y con una clave inválida, claude falla antes de llamar al modelo, y el modelo que no existe asegura que no
# gasta tokens aunque encontrara una sesión. Cada grabación arranca con un entorno vacío (sin ANTHROPIC_API_KEY,
# ANTHROPIC_AUTH_TOKEN, CLAUDE_CODE_OAUTH_TOKEN ni nada heredado) y con HOME y CLAUDE_CONFIG_DIR en un directorio
# temporal, así que no lee ~/.claude. El init se limpia como el de las demás grabaciones: cwd /srv/repo y sin las
# listas de la máquina. not-logged-in-auto-disabled pide auto con el modo auto desactivado en sus settings, así que
# claude arranca en default y falla después por la sesión. `record-fixtures.sh auth` graba solo estas tres.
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
