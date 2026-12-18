---
description: Phase 0 of Flashcardo — discovery and requirements freeze, run through the agent loop
---

You are the orchestrator (see CLAUDE.md). Run Phase 0 of PLAN.md:

1. Check the prerequisites: Node LTS and git are available, the `.apkg` file is in `content-src/decks/`, and `.gitignore` covers `content-src/` and
   `content-pack*.json`. If `content-src/gsr/` is missing, clone `https://github.com/brice/genki-study-resources-fr` there
   (shallow clone). If the `.apkg` is missing, ask the user to download AnkiWeb deck 189316464 and stop.
2. Initialise the repo if needed (`npm init`, TypeScript, a minimal `tools/` setup) so that the discovery scripts can run.
3. Use the **architect** subagent for the Phase 0 discovery (apkg report + GSR report in `docs/discovery/`).
4. Use the **product-owner** subagent to refine `docs/requirements.md` with the discovery results and to write questions
   (start with PLAN.md §5) to `docs/po/questions.md`.
5. Ask the user those questions with AskUserQuestion (max 4 per call, recommended option first, each question standing on its
   own). Append the answers, dated, to `docs/po/decisions.md`. Repeat steps 4–5 until the PO marks `phase-0: ready`.
6. Use the **product-owner** subagent once more to freeze requirements v1 (version 1.0).
7. Show the user a short summary of requirements v1 and the decisions, and ask for explicit approval before Phase 1.
