---
description: Design and build the next Flashcardo phase (PLAN.md §3) in this session, with the project skills
---

Follow CLAUDE.md "How we work". Find the next phase that isn't done, using `docs/orchestrator-status.md` (or the phase
given in the arguments: $ARGUMENTS).

1. **Design**: architecture.md, ADRs and tickets `docs/tasks/T-<n>-*.md`. Every R-number of the phase is covered by a
   ticket. Commit `Phase <n> design: …`.
2. **Build**: for each ticket, in dependency order, use test-driven-development, then verification-before-completion
   (`npm run check`), Dev report, `dev-done`, `npm run guard`, commit `T-<id>: <summary>`, push, CI check by sha. On any
   failure, use systematic-debugging. Post one status line per ticket.
3. **Close**: /code-review on the phase diff, fix the findings, update `docs/orchestrator-status.md`, and go on to the next
   phase (fast track until Phase 7). After Phase 7: `/review` by the product-owner agent, correction rounds, final demo.
