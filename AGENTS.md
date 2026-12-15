# Working on My Learning Framework

## Every change requires an issue and a pull request

Never commit or push directly to `main`, including for documentation, maintenance, agent instructions and small fixes.

1. Find or create a GitHub issue before editing. Record the goal and how to verify it.
2. Fetch origin and create a branch from the latest `origin/main`. Use a name such as `docs/1-project-foundation` or `feat/12-practice-events`.
3. Keep changes scoped to that issue. Run relevant checks and review the diff. Commit only on the issue branch.
4. Push the branch and open a pull request targeting `main`. Include `Closes #<issue-number>`, a summary and verification results. Report any checks you could not run.
5. Leave the PR open for review unless the user requests a merge. All changes to `main` must go through a pull request. Never bypass the hooks or force-push to `main`.

If GitHub is unavailable, report the blocker and preserve local work. Do not substitute a direct commit.

## Project references

Read [the principles](PRINCIPLES.md), [the implementation plan](PLAN.md) and [the architecture](ARCHITECTURE.md) before making design changes.

## Desktop testing

Prefer headless checks. Place any visible test window on Hyprland workspace 5 without switching the active workspace. Use per-launch placement or an isolated compositor and verify placement by window or process ID.
