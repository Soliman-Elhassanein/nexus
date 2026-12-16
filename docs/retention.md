# Concept reviews and backups

Run `npm ci` in Nexus before starting the server or running the tests. Rebuild the combined plugin following [daily training](daily-training.md). Nexus schedules concept recall per node.

In **Record evidence**, choose Recall and check the FSRS option for a concept retrieval. Alternatively, return to Today after a linked Learning Paths practice chat. Inspect the latest ten untagged attempts under Recent synced practice in Today. Confirm the chapter before tagging an attempt. The tagging day is the initial study date, so sync and tag on the day of practice. Leave facts in LearnHarness flashcards. Nexus never creates a flashcard or schedules an untagged attempt. It cannot detect identical content entered manually into both systems.

Open Concept reviews during retrieval time. New questions use chapter-specific prompts and exclude previous questions. Grade the response independently of earlier work. A demonstrated answer maps to FSRS Good. Assisted and failed answers are recorded separately and both use Again because neither shows independent retrieval. Moving on or skipping contributes no grade. Defer changes the reminder date only.

Assessment history retains answers, host verdicts and previous grades with reasons. Correcting a grade recomputes the schedule from the original study dates, including all subsequent attempts. The scheduler uses deterministic day intervals with short-term steps disabled. The separate host record remains unchanged.

## Export and restore

Use a private directory. These SQLite snapshots include all Nexus learner data in plaintext. They exclude external LearnHarness files, credentials and flashcards.

```sh
node scripts/backup.mjs export "$NEXUS_DB" "$HOME/nexus-backup.sqlite"
node scripts/backup.mjs restore "$HOME/nexus-backup.sqlite" "$HOME/nexus-restored.sqlite"
```

Both commands require new destination paths. To use the restored copy, stop the old server, set NEXUS_DB to the restored path and restart with the same token and port. Use a trusted backup from the same Nexus version.

Run `npm test` and the [integration smoke test](integration.md#reproduce-the-headless-check). The latter exports after practice, restores into a new file, starts a fresh server and compares the entire review queue along with the goal, task, open gap and answers.
