# LearnHarness integration and architecture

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

The Learning Paths launcher prepares teaching and practice prompts and calls the LearnHarness chat creation route in process. A map stands in for browser storage. The test delivers the staged prompts to the real chat handler with scripted model replies and a scripted learner answer. It also attaches an existing practice chat manually. The separate desktop check below covers navigation and live inference.

The plugin calls nexus.sync twice for the linked practice chat. The host exits and the server restarts with the same database. The test expects one answer, (4,6), and a request to explain the solution. A separate assisted attempt changes the recommendation to independent practice. The test removes the profile and database on exit.

## Server contract

For a persistent run, set NEXUS_DB to a private SQLite file outside the checkout and NEXUS_TOKEN to a random secret. Run `node src/server/server.mjs`. The adapter needs the same token and optional NEXUS_PORT (default 47831), either in its environment or as `{"port", "token"}` in `nexus.json` inside the plugin's data directory. Only loopback connections are accepted. Send the token as a Bearer credential. Answers are stored locally in plaintext.

- POST /attempts accepts up to 64 KiB of JSON. The adapter sends pathId, nodeId, chatId, problemId, question, answers, outcome, rung and verdict. A hint rung records the reported level. It does not represent the full hint transcript.
- Nexus derives concept IDs from the path and node and activity IDs from the chat and problem call. One concluded problem counts once across revisions. A new attempt returns 201, an identical retry returns 200 and conflicting evidence returns 409.
- GET /progress/{concept} returns the evidence and a next task based on the most recently inserted attempt. This prototype assumes one profile and chronological sync. Independent success prompts explanation. Other outcomes prompt a retry.

Today automatically syncs linked native text practice when opened or refreshed. The explicit nexus.sync call with { chatId } remains available. Unanswered, pending and dismissed problems are omitted.

## Live desktop verification, 2026-12-15

Ran the same pinned checkouts in Electron 44.9.3 against a local Next.js development server, with an isolated profile and Sonnet through the LearnHarness Claude Code provider. The model generated the prompts and verdicts live. Browser automation supplied the learner answers. This tests integration, not a human learner's progress.

1. Seed a one-node path for adding two vectors and open Learning Paths in the desktop sidebar. Use Start Teaching Chat. The staged prompt arrived automatically. The model explained coordinate addition, then accepted (3,4) for (4,-2) + (-1,6).
2. Return to that node and use Start Practice Chat. The model asked for (3,-2) + (5,4). Calling nexus.sync while the problem was open returned an empty list.
3. Submit the calculation yielding (8,2) through the practice editor. The host recorded solved with a null hint rung. Call nexus.sync twice through the plugin transport with the practice chat ID. The same activity returned duplicate false then true.
4. Stop Electron, the LearnHarness web server and Nexus. Restart only Nexus with the same database. GET /progress/{concept} returned exactly one attempt, its answer and verdict, and an explanation task based on that activity.

The seeded path had no Architect conversation. Its architect.get lookup returned HTTP 500 for the missing session. Both child sessions still worked. Creating a path through Architect remains untested.

Learning Paths marked the node consolidated after the teaching probe. Nexus should keep that label separate from evidence of delayed recall or transfer.
