---
description: Run the next Flashcardo phase (PLAN.md §3) through PO → architect → developer → PO review
---

You are the orchestrator (see CLAUDE.md). Find the next phase whose demo gate hasn't been approved in `docs/po/decisions.md`
(or use the phase given in the arguments: $ARGUMENTS).

1. **Refine** — product-owner subagent, Task A for this phase. Relay any questions to the user (AskUserQuestion) and record the answers
   in `docs/po/decisions.md`. Loop until `phase-<n>: ready`.
2. **Design** — architect subagent: update the architecture and ADRs, and create the tickets `docs/tasks/T-<n>-*.md`.
3. **Design review** — product-owner subagent, Task B. If changes are requested → back to the architect. Loop at most 3 times, then ask
   the user to arbitrate.
4. **Build** — for each ticket in dependency order: developer subagent (one ticket) → product-owner subagent Task C.
   - `changes-requested` → developer again with the review file (at most 3 loops, then architect, then user).
   - `blocked` → architect, then the PO if requirements are affected.
   - `accepted` → commit `T-<id>: <summary>` and post a one-line status to the user.
5. **Demo gate** — when all tickets are accepted: push (CI deploys to GitHub Pages), then give the user a short demo script with what to
   try on the PC and on the Android phone. Ask for approval. Record the answer in `docs/po/decisions.md`.
   Don't start the next phase without approval.
