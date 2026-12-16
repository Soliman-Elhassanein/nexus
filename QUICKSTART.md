# Use Nexus locally

From the combined project checkout on Linux, run `./nexus` and choose **Nexus Today** in the LearnHarness sidebar. The first launch downloads pinned LearnHarness and Learning Paths sources and builds their dependencies. Allow several GB of disk space. The launcher uses Bash, Git, curl, OpenSSL, flock, Node.js and npm. Node 22.24.0 was tested. If that version is installed with mise, the launcher selects it.

- `./nexus --setup` prepares dependencies without opening an app.
- `./nexus --web` serves the same plugin in a browser at [localhost](http://127.0.0.1:38475). Stop it with Ctrl+C.
- `./nexus` opens the Electron development shell and stops the local services when it exits.

The launcher uses LearnHarness development mode on loopback. Use a trusted personal workstation. It enables community plugins inside a dedicated profile and installs the combined Learning Paths and Nexus plugin there. It never installs into a regular LearnHarness profile. Keep the terminal open during a session.

## First training day

1. Set one goal in Today. Add a chapter or try the chain rule example. Attempt the placement question and choose whether to review a prerequisite.
2. Choose a full day, five-minute minimum or recovery day. Finish or pause tasks manually. Defer a difficult question with the next step and what would count as resolving it.
3. For AI lessons, configure a provider and choose models in LearnHarness Settings. The planner works without a provider. Model use may consume quota. Open Learning Paths to create a path and launch a linked practice chat. Nexus chapters are separate from host nodes.
4. Record evidence in Today or use **Sync practice to Nexus** in a linked practice chat. Tag only concept retrieval for the appropriate chapter. Fact cards stay in LearnHarness. Inspect results and corrections in Assessment history.
5. Use the weekly review to record energy, inspect the evidence and choose or override the proposed workload.

## Files and recovery

The default profile is `~/.local/share/nexus-learning` or `$XDG_DATA_HOME/nexus-learning`. Override it with an absolute `NEXUS_HOME`. Keep this directory private. The cache under `$XDG_CACHE_HOME/nexus-learning` (default `~/.cache/nexus-learning`) contains pinned checkouts and builds. The launcher runs one instance at a time. Ports default to 38475 for LearnHarness and 47831 for Nexus. Override with NEXUS_WEB_PORT and NEXUS_PORT. Check host.log and server.log in the profile for startup errors.

The following commands back up the default Nexus database and verify a separate restored copy. Choose unused destination filenames. LearnHarness chats, provider settings, path data and flashcards live outside this snapshot. Back up the whole private profile separately with the app stopped to preserve those files.

```bash
profile="${NEXUS_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/nexus-learning}"
node backup.mjs export "$profile/records.sqlite" "$HOME/nexus-backup.sqlite"
node backup.mjs restore "$HOME/nexus-backup.sqlite" "$profile/restored.sqlite"
NEXUS_DB="$profile/restored.sqlite" ./nexus
```

## Verification

```bash
npm ci
npm test
./nexus --setup
cache="${XDG_CACHE_HOME:-$HOME/.cache}/nexus-learning"
bash tests/smoke.sh "$cache/host-cbc191211457e289de8877a64e91919779aa601c" "$cache/paths-7677420d9df19f91d292a5b90d2515bbde4339eb"
node_modules/.bin/playwright-core install chromium
npm run test:browser
```

Browser tests use a temporary profile, ports 38476 and 47834, and the same cache lock as the desktop launcher. They start the host twice to verify persistence. Stop the regular instance before running them.

See [integration](PHASE-0.md), [training](PHASE-1.md), [chapters](PHASE-2.md), [retention](PHASE-3.md) and [workload](PHASE-4.md) for details. The launcher supersedes the manual setup instructions for routine use.
