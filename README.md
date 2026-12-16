# Nexus

Nexus is a training coach for [LearnHarness](https://github.com/amosblomqvist/learnharness). It plans each study day, schedules reviews, and keeps a record of what you have shown you can do.

Nexus builds on the [Learning Paths](https://github.com/kerr-mwv/learning-path-plugin) plugin. The work is split like this:

| Part | Decides |
| --- | --- |
| Learning Paths | What to learn and in what order |
| LearnHarness | How each lesson and practice session is taught |
| Nexus | When to study, how much, and when to come back to something |

> **Status:** early. Nexus runs on Linux only and has been tested with LearnHarness 0.9. Expect rough edges, and back up your records.

## What Nexus does

- **Plans your day.** A full day is two 2-hour blocks with recall, two work periods, a break and a wrap-up. On a hard day, pick the 5-minute minimum or a recovery day instead.
- **Doesn't pile up missed work.** After a missed day, Nexus replans from today. It carries forward priorities, not hours.
- **Tracks passes through each topic.** Every Learning Paths node moves through Survey, Acquisition, Understanding, Application and Integration. You can skip or combine passes.
- **Captures practice automatically.** Finished practice attempts in Learning Paths sessions are pulled into Nexus when you open Today.
- **Schedules reviews.** Concepts you tag for review are scheduled with [FSRS](https://github.com/open-spaced-repetition/ts-fsrs), so the gap grows when you remember and shrinks when you don't.
- **Keeps kinds of knowledge apart.** Recall, explanation, application and transfer each have their own history. Memorizing a formula doesn't count as understanding its proof.
- **Lets you defer what you don't get yet.** Park a hard question as *understanding debt*, with the next step, a revisit date and what would count as resolving it. Gaps that block the next topic come first.
- **Adjusts your workload weekly.** A weekly review looks at your energy and evidence and proposes a lighter week, a steady one, a more challenging one, or a week spent on prerequisites. You can override it.

## Requirements

- Linux with a systemd user session
- Bash, Git, curl, OpenSSL and flock
- Node.js 22.24 or later, and npm
- The LearnHarness desktop app (tested with 0.9), with an AI provider set up in its Settings

The installer downloads and builds a pinned copy of Learning Paths, so the first run needs a network connection.

## Install

```bash
git clone https://github.com/Soliman-Elhassanein/nexus.git
cd nexus
./nexus --install
```

Then restart LearnHarness. **Learning Paths** and **Nexus Today** appear in the left sidebar.

In **Settings → Community plugins**, you will only see one entry, called **Learning Paths**. Nexus ships inside that plugin, so it has no row of its own.

If you already installed Learning Paths from the community catalog, uninstall it in Settings first. LearnHarness keeps the plugin's data when you uninstall it, so your existing paths carry over to Nexus. The installer will not overwrite a Learning Paths install that it didn't make.

### What the installer changes

- It puts the combined plugin in `~/.config/LearnHarness/data/plugins/learning-path` and turns it on. Your other plugins, chats and settings are left alone. The original `plugins-state.json` is saved once as `plugins-state.json.nexus-backup`.
- It starts the Nexus server as the systemd user service `nexus-learning`. The service listens on `127.0.0.1:47832` and starts at login.
- It copies the server to `~/.local/share/nexus-learning/native/app`. Changing branches in your clone doesn't affect the running service.

### Update or remove

To update, pull the latest code and run the installer again:

```bash
git pull
./nexus --install
```

To remove Nexus, run `./nexus --uninstall`. This stops the service and removes the plugin build. It keeps your Nexus records and your Learning Paths curricula.

## Try it without touching your LearnHarness

`./nexus` runs Nexus in a separate LearnHarness profile, with its own chats and settings. It downloads and builds LearnHarness itself, which takes several GB of disk space. `./nexus --web` serves the same profile in your browser at `http://127.0.0.1:38475`.

This mode uses LearnHarness development mode. Use it on a computer you trust, and keep the terminal open while you study.

## A training day

1. Open **Learning Paths** and pick a path, or ask its Architect to make one.
2. Open **Nexus Today**. Choose a node under **Current node** and pick the pass you're on.
3. Choose a full day, the 5-minute minimum, or a recovery day.
4. Start or resume teaching and practice sessions from the task buttons. Mark time slots as finished yourself.
5. Come back to Today or press **Refresh** to pull in practice results. Tag the concepts you want reviewed later.

Due reviews show up in the recall slots. Once a week, fill in the weekly review to set next week's load.

## Your data

Everything stays on your computer. The Nexus server only accepts connections from the same machine, and only with a token that the installer creates.

| What | Where |
| --- | --- |
| Nexus records (installed) | `~/.local/share/nexus-learning/native/records.sqlite` |
| Nexus records (`./nexus` profile) | `~/.local/share/nexus-learning/records.sqlite` |
| Learning Paths curricula | `~/.config/LearnHarness/data/plugins/learning-path/data` |

Records are stored as plain text in SQLite, including your answers and notes. Keep these folders private. To back up the installed records:

```bash
node scripts/backup.mjs export ~/.local/share/nexus-learning/native/records.sqlite ~/nexus-backup.sqlite
```

[Retention and backups](docs/retention.md) covers restoring.

## Guides

- [Quick start](docs/quickstart.md): launcher options, file locations and moving older records
- [Daily training](docs/daily-training.md): time blocks, recovery days and deferred questions
- [Learning paths](docs/learning-paths.md): node selection, learning passes and evidence
- [Retention and backups](docs/retention.md): review scheduling, grade fixes and recovery
- [Weekly review](docs/weekly-review.md): how workload suggestions are made and overridden
- [LearnHarness integration](docs/integration.md): the local server, plugin and test setup
- [Learning principles](docs/principles.md): the rules Nexus was designed around

## Development

```bash
npm ci
npm test
```

The [verification steps](docs/quickstart.md#verification) also run a LearnHarness integration test and headless browser checks.

| Folder | Contents |
| --- | --- |
| [src/plugin](src/plugin) | Today view, styles and the LearnHarness adapter |
| [src/server](src/server) | Local HTTP server, SQLite records, planner and scheduling |
| [src/shared](src/shared) | Passes, skills and outcomes used by both sides |
| [scripts](scripts) | Plugin build, native install and backup tools |
| [tests](tests) | Unit tests, LearnHarness integration and browser checks |
| [docs](docs) | Guides and technical notes |

Bug reports and pull requests are welcome. For larger changes, open an issue first so we can agree on the approach. Please run `npm test` before sending a pull request.

## License

Nexus is licensed under the [GNU Affero General Public License v3.0](LICENSE).

The plugin build bundles Learning Paths, which is also AGPL-3.0, and runs inside LearnHarness, also AGPL-3.0. Nexus is an independent project and is not part of either.
