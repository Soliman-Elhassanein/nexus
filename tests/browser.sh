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
