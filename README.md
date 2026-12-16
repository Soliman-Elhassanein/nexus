# Nexus

Nexus adds daily training, spaced review and workload planning to LearnHarness. Learning Paths manages your curriculum. Nexus Today turns the selected node, due reviews and open questions into a training day.

## Get started

On Linux, run the launcher from the repository root.

```bash
./nexus
```

The first launch downloads and builds LearnHarness and Learning Paths in a dedicated profile. Open **Learning Paths** to create a path, then select **Nexus Today**. Use `./nexus --web` to run in a browser.

To use Nexus inside the LearnHarness app you already have, run `./nexus --install` and restart LearnHarness. `./nexus --uninstall` removes it and keeps your records.

See the [quick start](docs/quickstart.md) for prerequisites, profile locations and migration instructions.

## Guides

- [Daily training](docs/daily-training.md) covers time blocks, recovery and deferred questions.
- [Learning paths](docs/learning-paths.md) explains node selection, learning passes and evidence.
- [Retention and backups](docs/retention.md) covers review scheduling, grade corrections and database recovery.
- [Weekly review](docs/weekly-review.md) explains workload recommendations and overrides.
- [LearnHarness integration](docs/integration.md) describes the local server, plugin and test environment.

## Repository layout

| Directory | Contents |
| --- | --- |
| [src/plugin](src/plugin) | Today interface, styles and LearnHarness adapter |
| [src/server](src/server) | Local HTTP server, SQLite records, planner and scheduling logic |
| [src/shared](src/shared) | Learning passes, skills and assessment outcomes used by both sides |
| [scripts](scripts) | Plugin build, native install and database backup tools |
| [tests](tests) | Unit tests, LearnHarness integration and headless browser checks |
| [docs](docs) | User guides and technical notes |

## Development

Use Node.js 22.24.0 and run `npm ci` followed by `npm test`. The [verification guide](docs/quickstart.md#verification) includes the LearnHarness integration test and headless browser checks.
