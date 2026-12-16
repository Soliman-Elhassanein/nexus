#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
NEXUS_HOME=$(mktemp -d)
export NEXUS_HOME
export NEXUS_WEB_PORT=38476 NEXUS_PORT=47834
unset NEXUS_DB
stop() {
  if [[ -n ${launcher:-} ]]; then
    kill "$launcher" 2>/dev/null || true
    wait "$launcher" || true
    launcher=
  fi
}
cleanup() {
  stop
  rm -rf "$NEXUS_HOME"
}
trap cleanup EXIT
./nexus --setup
LP=${XDG_CACHE_HOME:-$HOME/.cache}/nexus-learning/paths-7677420d9df19f91d292a5b90d2515bbde4339eb
node --experimental-strip-types --input-type=module - "$LP" <<'JS'
import fs from 'node:fs'
const { makePath } = await import(process.argv[2] + '/tests/fixtures.ts')
const path = makePath()
path.title = 'Learn calculus'
const nodes = path.modules[0].nodes
nodes[1].title = 'Chain rule'
nodes[1].childSessions = []
nodes[2].title = 'Limits'
const dir = process.env.NEXUS_HOME + '/data/plugins/learning-path/data/paths'
fs.mkdirSync(dir, { recursive: true })
fs.writeFileSync(dir + '/' + path.id + '.json', JSON.stringify({ schemaVersion: 1, revision: 1, path }))
JS
for phase in first restart; do
  ./nexus --web >"$NEXUS_HOME/start.log" 2>&1 &
  launcher=$!
  for i in {1..600}; do
    if ! kill -0 "$launcher" 2>/dev/null; then cat "$NEXUS_HOME/start.log"; exit 1; fi
    if grep -q 'Nexus Today is available' "$NEXUS_HOME/start.log"; then break; fi
    sleep .2
  done
  grep -q 'Nexus Today is available' "$NEXUS_HOME/start.log"
  node tests/browser.mjs "$phase"
  stop
done
