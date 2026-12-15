# Personal learning framework — implementation plan

[Learning principles](PRINCIPLES.md) · [Architecture](ARCHITECTURE.md)

**First usable outcome** — Open LearnHarness, see today's two study blocks, complete a lesson, defer a gap and return later to a plan that remembers both the progress and the gap.

Build one LearnHarness plugin and one independent local server. The server owns the learning record and plan. Its six modules communicate through interfaces and internal events. The plugin presents the plan and translates LearnHarness activity into evidence through a REST API.

## Starting point

Focused repository tests and simulated session handoffs passed during evaluation. A live lesson, practice session and server round trip remain unverified. All phases below are planned work.

| Component | Decision |
|---|---|
| [LearnHarness](https://github.com/amosblomqvist/learnharness) | Keep upstream teaching, practice, graph and flashcards. |
| [Learning Paths](https://github.com/kerr-mwv/learning-path-plugin) | Validate in the live host, then extend as our single plugin. Keep curriculum decisions portable. |
| [MasteryHarness](https://github.com/wangdepin/MasteryHarness) | Use its treatment of hints, skipped questions and concept reviews as a reference. |
| [Tobias's fork](https://github.com/TobiasSamsonsen/learnharness) | Study placement and prerequisite mapping. Preserve separate measures of learning. |

Keep license notices and attribution for reused code. Choose the server language and database in phase 0 and record the choice in the architecture document.

## Phase 0 — Prove the integration

1. Run LearnHarness and Learning Paths in an isolated profile. Complete one teaching session and one practice problem. Check what the plugin can read about the concept, answer, hints and outcome.
2. Keep session launching in the adapter. If automatic launch fails, let the learner open a session manually and link it to the plan.
3. Implement the smallest server path that accepts one attempt, stores it and returns progress and a next activity. Give each attempt a stable identifier so retries cannot count twice.
4. Map host identifiers to server-owned concept and activity identifiers. Store enough evidence to explain the recommendation with LearnHarness closed.

**Done when** the plugin submits a real attempt twice, the server records it once, and after a restart the API still returns the progress and next activity with LearnHarness closed.

## Phase 1 — Complete a training day

*Principles 0, 3 and 5*

- Create one learning goal and a Today view. Show the next task, its purpose and the time available.
- Support a full day, a lighter minimum and recovery. Start each full block with 10 minutes of retrieval, two 45-minute work periods separated by a 10-minute break, and 10 minutes of consolidation.
- Let the learner finish, pause or defer. Save the missing understanding, importance, blocking status, next action, revisit date and what would resolve it.
- Replan missed work within the next available time budget.

**Done when** a morning deferral appears in the evening plan, a completed task stays complete, and missing the evening block produces a manageable next day.

## Phase 2 — Personalize the learning path

*Principles 2, 4 and 5*

- Use a short placement task to identify prior knowledge and missing prerequisites. Suggest intermediate resources and let the learner accept or dismiss a detour.
- Support survey, acquisition, understanding, application and integration. Different chapters can be on different passes at once.
- Track recall, explanation, independent application and transfer separately. Link each judgment to evidence and distinguish untested skills from failed attempts.

**Done when** a learner can memorize a formula, defer its derivation, continue with a nonblocking topic, then revisit the derivation through a prerequisite lesson. Successful recall survives the deferral.

## Phase 3 — Schedule retention and verify assessments

*Principles 1, 4 and 6*

- Keep fact reviews in the existing flashcard system. Use FSRS for concept retrieval supported by tagged practice evidence. Avoid scheduling the same retrieval task in both places.
- Distinguish independent success, assisted success, failed retrieval and deliberate deferral. A skip alone leaves memory estimates unchanged.
- Let the learner inspect and correct grades. Recompute affected estimates and review dates from the corrected evidence.
- Test export and restore of goals, progress, evidence, outstanding gaps and schedules in a fresh server instance.

**Done when** a delayed review uses a fresh question, correcting an invalid grade repairs its downstream effects, and a restored record produces the same review queue.

## Phase 4 — Adapt the workload

*Principles 0, 2, 3 and 6*

- Review consistency, new material covered, delayed recall, explanation, independent application and unresolved gaps weekly.
- Increase challenge gradually when independent performance holds up. Reduce acquisition when important gaps or fatigue accumulate.
- Explain each proposed change and allow an override. Test changes against later independent performance.

**Done when** a weekly review can justify a lighter week, a prerequisite detour or a harder task using the learner's own evidence.

## Keep the first version small

Start using the system after phase 1. Let actual training guide later priorities. Separate services, a message broker, mobile clients and advanced skill-rating models can wait until a specific need emerges.
