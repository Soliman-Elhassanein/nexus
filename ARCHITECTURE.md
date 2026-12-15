# Personal learning framework

[Learning principles](PRINCIPLES.md) · [Implementation plan](PLAN.md)

## Decision

Start with one local learning server and one LearnHarness plugin. The server runs independently of LearnHarness. Its modules share a process and a persistent database. Each module owns its records and exposes an interface. Other modules use that interface or consume events instead of accessing its tables directly.

The plugin presents the learning plan and sends learning evidence to the server through a REST API. Future clients can use the same API. The server must retain enough information to reconstruct progress and plan the next session even if LearnHarness is unavailable.

## Responsibilities

| Module | Owns |
| --- | --- |
| Curriculum | Goals, resources, prerequisites and learning passes |
| Training | Daily plans, workload, recovery and replanning |
| Assessment | Attempts, hints, grading evidence and corrections |
| Learner | Separate estimates for recall, comprehension and independent application |
| Retention | Concept review dates and memory estimates |
| Understanding debt | Deferred gaps, dependencies, revisit dates and resolution evidence |

## Example

A learner recalls a formula and postpones its derivation. Assessment records the successful recall. Retention updates the formula's review date. Understanding debt records the deferred derivation. Training schedules a follow-up. Deferral alone provides no evidence of failed recall.

## Integration boundaries

Use Learning Paths as the starting point for the plugin integration. Keep LearnHarness-specific identifiers and session-launch behavior in the adapter. Prefer public plugin APIs and retain a manual handoff if automatic session creation breaks.

Use internal events initially. Extract a module into a separate service only when independent deployment, isolation or scaling justifies it. Server language and database selection remain open.

## First integration check

Capture one practice attempt through the plugin, record it once even if delivery is retried, restart the server, and retrieve the resulting progress and next activity through the API with LearnHarness closed.
