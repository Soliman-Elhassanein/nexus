# Phase 0 integration and architecture

Nexus runs as a local Node.js process with SQLite. Both the plugin and server use JavaScript. SQLite gives the server a durable unique key and atomic writes without another service. Tested on Node 22.24.0, where node:sqlite emits an experimental warning.

## Reproduce the headless check

Run from Nexus with Node 22.24.0, npm, Bash, OpenSSL and GNU coreutils. Use fresh checkouts. The harness temporarily writes a script into LearnHarness so its imports use the host's dependencies.

```sh
work=$(mktemp -d)
git clone https://github.com/amosblomqvist/learnharness "$work/lh"
git clone https://github.com/kerr-mwv/learning-path-plugin "$work/lp"
git -C "$work/lh" checkout cbc191211457e289de8877a64e91919779aa601c
git -C "$work/lp" checkout 7677420d9df19f91d292a5b90d2515bbde4339eb
(cd "$work/lh" && ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci)
(cd "$work/lp" && npm ci && npm run build)
node --test tests/adapter.test.mjs
bash tests/smoke.sh "$work/lh" "$work/lp"
```

The test loads a temporary copy of Learning Paths with adapter.cjs as the backend entry. The wrapper calls the original backend and reuses its sessions.forChat handler to resolve the path node. Keep upstream licenses with their respective checkouts. Both projects use AGPLv3.

The Learning Paths launcher prepares teaching and practice prompts and calls the LearnHarness chat creation route in process. A map stands in for browser storage. The test delivers the staged prompts to the real chat handler with scripted model replies and a scripted learner answer. It also attaches an existing practice chat manually. Desktop navigation, live model quality and human interaction remain unverified.

The plugin calls nexus.sync twice for the linked practice chat. The host exits and the server restarts with the same database. The test expects one answer, (4,6), and a request to explain the solution. A separate assisted attempt changes the recommendation to independent practice. The test removes the profile and database on exit.

## Server contract

For a persistent run, set NEXUS_DB to a private SQLite file outside the checkout and NEXUS_TOKEN to a random secret. Run `node server.mjs`. The adapter needs the same token and optional NEXUS_PORT (default 47831). Only loopback connections are accepted. Send the token as a Bearer credential. Answers are stored locally in plaintext.

- POST /attempts accepts up to 64 KiB of JSON. The adapter sends pathId, nodeId, chatId, problemId, question, answers, outcome, rung and verdict. A hint rung records the reported level. It does not represent the full hint transcript.
- Nexus derives concept IDs from the path and node and activity IDs from the chat and problem call. One concluded problem counts once across revisions. A new attempt returns 201, an identical retry returns 200 and conflicting evidence returns 409.
- GET /progress/{concept} returns the evidence and a next task based on the most recently inserted attempt. This prototype assumes one profile and chronological sync. Independent success prompts explanation. Other outcomes prompt a retry.

Sync is an explicit backend call with { chatId }. It covers native text practice only. Unanswered, pending and dismissed problems are omitted. The integration has no desktop sync control yet.
