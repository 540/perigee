#!/usr/bin/env bash
set -euo pipefail

# Records test/fixtures/antigravity-cli/ again with the real agy and gemini-4-carbon-low. Each recording keeps stdout in
# <name>.jsonl and stderr in <name>.stderr, with the same stdin and the same flags the backend passes. The cleanup
# leaves the cwd of the init as /srv/repo and its list of tools empty. usage-limit.synthetic does not come from here:
# it is written by hand.

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/test/fixtures/antigravity-cli"
mkdir -p "$out"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
repo="$(cd "$work" && pwd -P)/repo"
mkdir -p "$repo"

flags=(--output-format stream-json --input-format stream-json)
model=(--model gemini-4-carbon --effort low)

message() {
  node -e 'process.stdout.write(`${JSON.stringify({ event: "user", message: { role: "user", content: process.argv[1] } })}\n`)' "$1"
}

clean() {
  local name=$1 home=$2
  node -e '
    const [from, to, repo, home] = process.argv.slice(1)
    const fs = require("node:fs")
    const lines = fs.readFileSync(from, "utf8").trim().split("\n").map((line) => {
      const event = JSON.parse(line)
      if (event.event === "init") Object.assign(event.init, { cwd: "/srv/repo", tools: [] })
      return JSON.stringify(event).replaceAll(repo, "/srv/repo").replaceAll(home, "/srv/home")
    })
    fs.writeFileSync(to, `${lines.join("\n")}\n`)
  ' "$work/$name.out" "$out/$name.jsonl" "$repo" "$home"
  sed -e "s#$repo#/srv/repo#g" -e "s#$home#/srv/home#g" "$work/$name.err" > "$out/$name.stderr"
  echo "recorded $out/$name.jsonl"
}

record() {
  local name=$1 prompt=$2
  shift 2
  (cd "$repo" && message "$prompt" | agy "${flags[@]}" "$@" > "$work/$name.out" 2> "$work/$name.err") || true
  clean "$name" "$HOME"
}

# Not logged in: an empty HOME and an environment with nothing inherited, so agy does not read ~/.gemini.
record_not_logged_in() {
  local home
  home="$(cd "$(mktemp -d "$work/home.XXXXXX")" && pwd -P)"
  (cd "$repo" && message hola | env -i PATH="$PATH" HOME="$home" agy "${flags[@]}" --mode accept-edits "${model[@]}" \
    > "$work/not-logged-in.out" 2> "$work/not-logged-in.err") || true
  clean not-logged-in "$home"
}

record text 'Responde exactamente: pong' --mode accept-edits "${model[@]}" &
record schema 'Devuelve ok=true' --mode accept-edits "${model[@]}" \
  --json-schema '{"type":"object","properties":{"ok":{"type":"boolean"}},"required":["ok"],"additionalProperties":false}' &
record schema-mismatch 'Devuelve n=4' --mode accept-edits "${model[@]}" \
  --json-schema '{"type":"object","properties":{"n":{"type":"integer","minimum":5,"maximum":3}},"required":["n"],"additionalProperties":false}' &
record tools 'Ejecuta el comando `echo hello` y después responde exactamente: hecho' --dangerously-skip-permissions "${model[@]}" &
record permission-denied 'Ejecuta el comando `echo hello` y después responde exactamente: hecho' --mode accept-edits "${model[@]}" &
record unknown-model hola --mode accept-edits --model perigee-unknown-model &
record_not_logged_in &
wait
