# Weekly workload review

Expand **Weekly review** in Today. Record how you feel once a day. You can change that entry. A study day includes at least one finished non-break task or a recorded assessment. Coverage counts chapters assessed for the first time. A skill with no evidence shows as untested.

Nexus uses the last seven calendar days, including today. Recommendations do not take effect until you choose a load. The following starting heuristics are adjustable in `src/server/weekly.mjs`.

- Two tired days, two blocking gaps or four open gaps suggest lighter work. Remaining unreserved 45-minute periods become 25 minutes and one is used for consolidation. Already scheduled gap reviews keep their time.
- An outstanding placement review or a blocking gap suggests a prerequisite. The plan shows the lesson or the blocking question. Dismissed placements are excluded.
- At least three practice days, five assessments, 80% independent success, two independent applications and one successful delayed retrieval suggest a single unfamiliar problem per day. It uses an existing period.
- Otherwise the suggestion is to keep the current load.

Any choice can override the suggestion. A choice applies today and for the next six calendar days. Minimum and recovery days remain available. Completed tasks stay complete. The panel compares independent results at the time of the latest choice with results from subsequent days during that choice. These counts help evaluate a change but cannot establish causation.

Run `npm test` for simulated histories covering all four choices, follow-up performance and expiry. See [retention](retention.md) for setup and backups.
