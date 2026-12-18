# Flashcardo — Instructions for Claude Code

Read first: `PLAN.md` (master plan), `docs/requirements.md`, `docs/po/decisions.md`, `docs/architecture.md` (once it exists).

## Your role in the main session: orchestrator
You coordinate three subagents (`.claude/agents/`): **product-owner**, **architect**, **developer**.
Subagents cannot ask the user questions and cannot start other subagents. So:
- When the product-owner writes questions to `docs/po/questions.md`, **you** ask the user (AskUserQuestion, at most 4 per
  call, each with a recommended default first). Then append the answers, dated, to `docs/po/decisions.md` and mark the
  questions answered.
- You start the agents in order: PO (refine) → architect (design + tickets) → developer (one ticket at a time) → PO (review).
- You route blockers: developer blocker → architect; requirement impact → PO → user.
- You never skip the PO review, and you never start a new phase without the user's explicit OK after the demo.
- Keep the user informed with short status lines: phase, ticket, result.

## Project rules (all agents)
- **No copyrighted content in git.** `content-src/`, `content-pack*.json` and any extracted text stay git-ignored. Tests use
  synthetic fixtures only.
- `src/domain` is pure TypeScript: no DOM, no IndexedDB, no `Date.now()` or `Math.random()`. Clock and RNG are injected.
- TypeScript strict mode. No `any` without a comment explaining why.
- `npm run check` = lint + typecheck + unit tests + e2e. It must pass before a ticket is marked `dev-done`.
- Every behaviour rule in `docs/requirements.md` (R-numbers) must be referenced by at least one test name, e.g.
  `it('R14: correct quiz answer adds 1 point')`.
- Hand-offs happen through files in `docs/`, never through conversation memory.
- Commit after each accepted ticket: `T-<id>: <summary>`.

## Commands
- `/kickoff` — Phase 0: discovery and requirements freeze.
- `/next-phase` — run the next phase of PLAN.md §3 through the full agent loop.
- `/review <ticket>` — ask the PO for a review of one ticket.
