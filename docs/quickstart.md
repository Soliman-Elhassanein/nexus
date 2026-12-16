# Use Nexus locally

From the combined project checkout on Linux, run `./nexus` and choose **Nexus Today** in the LearnHarness sidebar. The first launch downloads pinned LearnHarness and Learning Paths sources and builds their dependencies. Allow several GB of disk space. The launcher uses Bash, Git, curl, OpenSSL, flock, Node.js and npm. Node 22.24.0 was tested. If that version is installed with mise, the launcher selects it.

- `./nexus --setup` prepares dependencies without opening an app.
- `./nexus --web` serves the same plugin in a browser at [localhost](http://127.0.0.1:38475). Stop it with Ctrl+C.
- `./nexus` opens the Electron development shell and stops the local services when it exits.

The launcher uses LearnHarness development mode on loopback. Use a trusted personal workstation. It enables community plugins inside a dedicated profile and installs the combined Learning Paths and Nexus plugin there. It only touches your regular LearnHarness profile through `--install`, described below. Keep the terminal open during a session.

## Install into your regular LearnHarness

`./nexus --install` adds Learning Paths and Nexus Today to the LearnHarness desktop app you already use. Your chats, other plugins and AI settings stay as they are.

- The plugin goes into `~/.config/LearnHarness/data/plugins/learning-path` and is enabled in `plugins-state.json`. A copy of the original state file is saved once as `plugins-state.json.nexus-backup`.
- The Nexus server runs as the systemd user service `nexus-learning`, starting at login on port 47832. It runs from a copy in `~/.local/share/nexus-learning/native/app`, so switching branches in this repository does not change it. Run `./nexus --install` again to update it.
- Records live in `~/.local/share/nexus-learning/native/records.sqlite`, separate from the launcher profile.
- The plugin reads the server port and token from `nexus.json` in its data folder.

Restart LearnHarness after installing. The installer refuses to replace a Learning Paths plugin it did not install.

`./nexus --uninstall` stops the service and removes the plugin build. It keeps your records and your Learning Paths curricula.

## First training day

1. Open **Learning Paths** in the Nexus profile. Choose an existing path or ask its Architect to create one. Configure a provider and models in LearnHarness Settings for AI sessions. Model use may consume quota.
2. Open **Nexus Today**. It starts with an in-progress node when available. Use **Current node** to change the focus and choose a learning pass. Today remembers that choice. You can work across paths without creating a second curriculum.
3. Choose a full day, five-minute minimum or recovery day. Use the session buttons on a task to start or resume teaching and practice. Finish time slots manually. Defer a difficult question with the next step and what would count as resolving it.
4. Return to Today or select **Refresh** to sync node progress, artifact notes, open errors and submitted text practice with verdicts. Under **Recent synced practice**, tag only concept recall for spaced review. Fact cards stay in LearnHarness. You can also record evidence manually.
5. Answer due reviews in the retrieval slots. Use the weekly review to record energy, inspect the evidence and choose or override the proposed workload.

### Existing records

Older chapters appear under **Legacy** in the node selector. Back up first. Choose a legacy chapter, select an unused destination node, then choose **Link history** and confirm. Check the path and module carefully. Linking preserves the chapter's pass, placement history, evidence, review schedule and gaps. It cannot be undone in the interface. A destination must still be on Survey and have no Nexus assessments or previous migration. Keep both records separate if the node already has history.

Removing a path archives its Nexus records. They remain available for reviews and inspection. Restoring the same path and node IDs reconnects them. The launcher only sees paths in its own LearnHarness profile.

## Files and recovery

The default profile is `~/.local/share/nexus-learning` or `$XDG_DATA_HOME/nexus-learning`. Override it with an absolute `NEXUS_HOME`. Keep this directory private. The cache under `$XDG_CACHE_HOME/nexus-learning` (default `~/.cache/nexus-learning`) contains pinned checkouts and builds. The launcher runs one instance at a time. Ports default to 38475 for LearnHarness and 47831 for Nexus. Override with NEXUS_WEB_PORT and NEXUS_PORT. Check host.log and server.log in the profile for startup errors.

The following commands back up the default Nexus database and verify a separate restored copy. Choose unused destination filenames. LearnHarness chats, provider settings, path data and flashcards live outside this snapshot. Back up the whole private profile separately with the app stopped to preserve those files.

```bash
profile="${NEXUS_HOME:-${XDG_DATA_HOME:-$HOME/.local/share}/nexus-learning}"
node scripts/backup.mjs export "$profile/records.sqlite" "$HOME/nexus-backup.sqlite"
node scripts/backup.mjs restore "$HOME/nexus-backup.sqlite" "$profile/restored.sqlite"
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

See [integration](integration.md), [training](daily-training.md), [learning paths](learning-paths.md), [retention](retention.md) and [workload](weekly-review.md) for details. The launcher supersedes the manual setup instructions for routine use.
