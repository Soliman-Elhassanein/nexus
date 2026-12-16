#!/usr/bin/env bash
set -euo pipefail
export NEXUS=$(cd "$(dirname "$0")/.." && pwd)
export LP=$(realpath "$2")
cd "$1"
profile=$(mktemp -d)
script=$(mktemp --suffix=.mjs ./nexus-XXXXXXXX)
cleanup() {
  if [[ -n ${pid:-} ]]; then kill "$pid" 2>/dev/null || true; fi
  rm -rf "$profile" "$script"
}
trap cleanup EXIT
cp "$NEXUS/tests/host.mjs" "$script"
export NEXUS_DB="$profile/nexus.sqlite" NEXUS_TOKEN=$(openssl rand -hex 32)
export LH_DATA_DIR="$profile/data" LH_AUTH_FILE="$profile/auth.json" OPENROUTER_API_KEY=fixture
mkdir -p "$LH_DATA_DIR/plugins/learning-path"
node "$NEXUS/scripts/build-plugin.mjs" "$LP" "$LH_DATA_DIR/plugins/learning-path/dist"
start() {
  node "$NEXUS/src/server/server.mjs" >"$profile/log" &
  pid=$!
  for i in {1..100}; do
    if grep -q listening "$profile/log"; then return; fi
    sleep .05
  done
  exit 1
}
export NEXUS_PORT=0
start
export NEXUS_PORT=$(awk '/listening/{print $NF}' "$profile/log")
NODE_ENV=test timeout 45 node_modules/.bin/tsx "$script"
kill "$pid"
wait "$pid" || true
node "$NEXUS/scripts/backup.mjs" export "$NEXUS_DB" "$profile/backup.sqlite"
export NEXUS_DB="$profile/restored.sqlite"
node "$NEXUS/scripts/backup.mjs" restore "$profile/backup.sqlite" "$NEXUS_DB"
start
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const { LH_DATA_DIR, NEXUS_PORT, NEXUS_TOKEN } = process.env
const { concept, activity, reviews } = JSON.parse(fs.readFileSync(LH_DATA_DIR + '/receipt.json'))
const response = await fetch('http://127.0.0.1:' + NEXUS_PORT + '/progress/' + concept,
  { headers: { Authorization: 'Bearer ' + NEXUS_TOKEN } })
const progress = await response.json()
assert.equal(progress.count, 1)
assert.deepEqual(progress.attempts[0].answers, ['(4,6)'])
assert.equal(progress.next.basedOn, activity)
assert.match(progress.next.task, /Explain/)
const endpoint = 'http://127.0.0.1:' + NEXUS_PORT
const today = await (await fetch(endpoint + '/today', { headers: { Authorization: 'Bearer ' + NEXUS_TOKEN } })).json()
assert.equal(today.goal, 'Linear algebra from canon')
assert.equal(today.tasks[0].status, 'done')
assert.equal(today.tasks[6].title, 'Sketch the vectors')
assert.equal(today.remaining, 185)
assert.equal(today.chapter.title, 'Vectors')
const [recall, explanation] = today.chapter.judgments
assert.equal(recall.outcome, 'Demonstrated')
assert.equal(today.chapter.evidence[0].answer, 'Add matching coordinates.')
assert.equal(today.chapter.evidence[recall.index].activity, activity)
assert.deepEqual(today.reviews, reviews)
assert.equal(today.gaps[0].action, 'Sketch the vectors')
assert.equal(explanation.outcome, 'Untested')
const send = body => fetch(endpoint + '/attempts', {
  method: 'POST', headers: { Authorization: 'Bearer ' + NEXUS_TOKEN }, body: JSON.stringify(body)
})
const original = progress.attempts[0]
assert.equal((await fetch(endpoint + '/progress/' + concept)).status, 401)
assert.equal((await send({})).status, 422)
assert.equal((await send(original)).status, 200)
assert.equal((await send({ ...original, answers: ['different'] })).status, 409)
const assisted = { ...original, problemId: 'another', outcome: 'solvedWithHints', rung: 'R2' }
assert.equal((await send(assisted)).status, 201)
const updated = await (await fetch(response.url, { headers: { Authorization: 'Bearer ' + NEXUS_TOKEN } })).json()
assert.equal(updated.count, 2)
assert.deepEqual(updated.attempts[0], original)
assert.match(updated.next.task, /Retry/)
console.log('Passed launch, manual link, teaching, practice, replay, restart, authentication, validation, conflict and assisted retry checks.')
JS
