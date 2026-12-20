# Flashcardo — Instructions for Claude Code

Read first: `PLAN.md` (master plan), `docs/requirements.md`, `docs/po/decisions.md`, `docs/architecture.md`,
`docs/orchestrator-status.md` (where we are).

## How we work: one session, with skills (decisions.md "2026-12-20 — Process change: single session with skills")
The main session does the design, the tickets, the code, the commits and the pushes itself. There are no architect or
developer subagents. The only agent kept is **product-owner** (`.claude/agents/`), for the final review after Phase 7.

Skills to use (`.claude/skills/`, reviewed and pinned, see `.claude/skills/VENDORED.md`):
- **test-driven-development**: for every production change (domain, tools, UI logic), write the failing test first, watch
  it fail, then write the code.
- **systematic-debugging**: for any failing test, CI failure or unexpected behaviour, find the root cause before fixing.
- **verification-before-completion**: before saying "done" or "passing", and before any commit or push, use fresh
  `npm run check` output as evidence.
- **frontend-design**: when designing or restyling UI (Phase 3 on), within the UI rules of the requirements.
- Built-in **/code-review** on each phase's diff before the phase is closed; **/security-review** for phases that touch
  auth, sync or storage (Phase 5); **/simplify** when code has grown messy.

Per phase (fast track until the end of Phase 7):
1. **Design**: update `docs/architecture.md`, the ADRs (`docs/adr/ADR-<nnn>-<slug>.md`) and the tickets
   `docs/tasks/T-<n>-<nn>.md` (format below) from the requirements and decisions. Commit `Phase <n> design: …`.
2. **Build**: one ticket at a time, in `depends-on` order. Set the status to `in-progress`, work test-first, get
   `npm run check` green, fill the Dev report, set the status to `dev-done`, run `npm run guard`, commit `T-<id>: <summary>`,
   push, and check CI by the pushed sha (command in `docs/orchestrator-status.md`).
3. **Close**: run /code-review on the phase's diff and fix the findings. Then the next phase starts right away. There is no
   per-phase demo gate.
- After Phase 7, the **product-owner** subagent reviews all phases against the requirements (`/review`). Then come a few
  correction rounds and one final demo for the user.
- Ask the user (AskUserQuestion, at most 4 questions, recommended option first) only what the requirements and
  decisions.md can't settle, or what only the user can provide. Append the answers, dated, to `docs/po/decisions.md`.
- Never change a requirement silently. A requirement conflict goes to the user and is recorded in decisions.md and in the
  requirements change log.
- Keep `docs/orchestrator-status.md` current, so work survives interruptions. Post short status lines (phase, ticket,
  result).

Ticket format: front matter `id`, `status` (todo | in-progress | dev-done | blocked), `depends-on`, `requirements`. Then
the sections Goal, Files, Interfaces & types (exact signatures), Steps, Tests (names prefixed with an R-number), Definition
of Done, Dev report (files changed, how each criterion is proven, coverage, limitations, commands run with their results).

## Project rules
- **No copyrighted content in git.** `content-src/`, `content-pack*.json` and any extracted text stay git-ignored. Tests use
  synthetic fixtures only. `content-src/` is read only by `tools/` at runtime on the user's PC.
- `src/domain` is pure TypeScript: no DOM, no IndexedDB, no `Date.now()` or `Math.random()`. Clock and RNG are injected.
- TypeScript strict mode. No `any` without a comment explaining why.
- `npm run check` = lint + typecheck + unit tests + e2e. It must pass before a ticket is marked `dev-done`.
- Every behaviour rule in `docs/requirements.md` (R-numbers) must be referenced by at least one test name, e.g.
  `it('R14: correct quiz answer adds 1 point')`.
- Fake timers for every timer test; no real waits in tests. For UI tickets, run the Playwright flows on the `pixel7` and
  `desktop` projects.
- Dependencies: only those named in the architecture. A new one needs an ADR. Prefer boring, well-known libraries; pin versions.
- Hand-offs happen through files in `docs/`, never through conversation memory.
- Work on `main` (push → CI → GitHub Pages). Commit messages end with the Co-Authored-By line.

## Commands
- `/next-phase`: design and build the next phase of PLAN.md §3 in this session (see above).
- `/review <ticket|phase>`: ask the product owner to review (used for the final review after Phase 7).
- `/kickoff`: Phase 0 (done; kept for reference).
