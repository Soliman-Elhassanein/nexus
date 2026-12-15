# Training with Nexus Today

Open **Nexus Today** in the LearnHarness sidebar and enter one goal. Use **Learning Paths** to open the hub for a lesson or practice. Return to Today and record progress yourself. Finishing a time slot records work done without making a mastery claim. The practice evidence API remains separate.

## Day choices

- **Full day** schedules two 120-minute blocks. Each begins with 10 minutes of recall, continues with two 45-minute periods separated by a 10-minute break, and ends with 10 minutes of consolidation.
- **Minimum** offers a five-minute recall and planning task.
- **Recovery** leaves the day unscheduled. Switching back restores the saved tasks for that mode.

Times are budgets. Pause keeps a task available for later and advances the suggestion to the next ready task. Remaining minutes include paused slots. Finish and defer remove a slot from the remaining budget.

When deferring, record the missing idea, importance, blocking status, next action, revisit date and resolution criterion. A morning gap due today takes an available evening work slot. If the evening is full, the gap remains visible. Resolve a scheduled gap by recording evidence or defer it to a later date.

On the next local calendar day, open or refresh Today. Due gaps get existing work periods, blocking gaps first. At most one additional unfinished work priority carries into a free slot. The plan never appends missed hours. Each day starts in full mode. The five-minute task and recovery remain available even when gaps are overdue.

## Run in an isolated profile

Use the pinned checkouts, dependency installation and Learning Paths build in [Phase 0](PHASE-0.md). From the Nexus checkout, with `work` still set, run the following in Bash. This creates a fresh profile and enables the one locally built community plugin only in that profile.

```sh
profile=$(mktemp -d)
export LH_DATA_DIR="$profile/data" LH_AUTH_FILE="$profile/auth.json"
export NEXUS_DB="$profile/nexus.sqlite"
export NEXUS_TOKEN=$(openssl rand -hex 32)
mkdir -p "$LH_DATA_DIR/plugins/learning-path"
node build-plugin.mjs "$work/lp" "$LH_DATA_DIR/plugins/learning-path/dist"
echo '{"version":1,"enabled":{"learning-path":true},"communityEnabled":true}' > "$LH_DATA_DIR/plugins-state.json"
(cd "$work/lh" && npm run plugins:setup)
node server.mjs &
nexus_pid=$!
(cd "$work/lh" && npm run dev)
kill "$nexus_pid"
```

Keep the profile path and reuse the database and data directory across sessions. The server and host must share the token and port. Use a private directory because answers, goals and gaps are stored in plaintext. The build wraps Learning Paths and includes its AGPLv3 license. Use a new output directory for each build.

The adapter reads GET /today and submits changes to POST /today with the date and revision from the latest response. A stale action cannot overwrite a newer plan. Refresh the view after a date change or a conflicting edit.

## Verify

Run `node --test tests/*.test.mjs` and `bash tests/smoke.sh "$work/lh" "$work/lp"`. The first suite simulates day changes with a real SQLite file. The second builds the combined plugin, records a finished task and a morning gap through LearnHarness, and checks both after restarting Nexus.

For a browser check, set a goal, finish recall, pause and resume the first work period, then defer a question to today. Check the first evening work period. Switch to recovery, minimum, then full. Resolve the question with evidence and reload to confirm it stayed resolved.
