# Status (hand-off between sessions)

**Resume:** start a NEW Claude Code session and say "continue Flashcardo from docs/orchestrator-status.md". Work in that
one session (CLAUDE.md "How we work"); no architect/developer subagents.

## Process (decisions.md 2026-12-19 "fast track" + 2026-12-20 "single session with skills")
- Fast track to the end of Phase 7: no per-ticket or per-phase PO gate, no demo gate.
- Per phase: design (architecture.md, ADRs, tickets) → each ticket test-first (skill test-driven-development) →
  `npm run check` green (verification-before-completion) → Dev report, `dev-done` → `npm run guard` → commit
  `T-<id>: <summary>` (+ `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`) → push → CI check by sha → next ticket.
  Phase end: /code-review on the phase diff (Phase 5: also /security-review).
- After Phase 7: product-owner agent reviews all phases (`/review`), correction rounds, one final demo for the user.
- CI check after a push:
  `curl -s "https://api.github.com/repos/alexandre-charreton/flashcardo/actions/runs?head_sha=<full sha>"` and the live
  `https://alexandre-charreton.github.io/flashcardo/version.json`.

## Where we are (2026-12-20)
- Phase 0, Phase 1: done.
- Phase 2 (content pipeline): **done**. T-2-01 … T-2-13 dev-done and pushed. Real pack built and imported in a real
  browser (counts in the T-2-13 Dev report). KANJIDIC2 is downloaded on the dev PC (content-src/kanjidic/, git-ignored).
  - Phase close: /code-review (high) on 1b302be..b7d4806 gave 4 findings, all fixed test-first in "Phase 2 close"
    (GSR commit read from an enclosing repo; huge files read before the size check; no retry after a failed import /
    same file not choosable again; extra words with a lesson outside 0–23 silently dropped).
- Phase 3 (engine, pure `src/domain`): **done**. T-3-01 … T-3-09 dev-done and pushed; rules report
  `docs/reviews/phase-3-rules-report.md` (33 rules, every one cited, all tests passing).
  - Phase close: /code-review (high) on 143dbc6..e9193a4 gave 3 findings, all fixed test-first in "Phase 3 close"
    (`6a73011`): events timed before their session start were dropped from the replay; R33 missed a (tr.)/(intr.) verb vs
    an unmarked word with the same meaning; the rules report ignored test files that failed to run.
  - Also in this range: the Kanas browse gojūon chart with a Hiragana | Katakana switch (user requests, decisions.md
    2026-12-20).
- Phase 4 (core UI): **in progress**. Design committed ("Phase 4 design: …"): architecture §13, ADR-014 (study storage
  and services), ADR-015 (session runtime, timer bar, dark mode), tickets T-4-01 … T-4-08. Build order: T-4-01, 02, 03,
  04, 05, 06, 07, 08. Ticket statuses are in their front matter.
- Phases 5–7: not started.

## Next session: start here
1. `git status` should be clean. Check CI for the last commit by sha (command above). A red CI: use
   systematic-debugging before any new work.
2. **Phase 4 (core UI)**: run /next-phase. Design first (architecture, ADRs, tickets T-4-*, commit `Phase 4 design: …`),
   then build each ticket test-first with the frontend-design skill and the Playwright flows on `pixel7` and `desktop`.
   Phase 4 wires the Phase 3 engine into the Learn, Revise and Quiz screens (PLAN.md §3).
3. Phase 4 close: /code-review on `<Phase 4 design commit>^..HEAD`, fix, update this file and the memory note.

Phase 3 modules for reference (all in `src/domain`, pure, clock/RNG injected; RNG is `seededRng` from `random.ts`):
`random`, `score`, `settings`, `timer`, `events`, `progress`, `pools`, `formats`, `faces` (shared by the next two),
`distractors`, `questions`, `learning`, `readingRules`. Test helpers: `tests/support/make-events.ts`,
`make-progress.ts`, `make-items.ts`, `faces.ts`.

## Key decisions to remember (details in docs/po/decisions.md)
- GSR: use the **French fork** (content-src/gsr/) for all GSR text; mixed English/French OK; app UI stays English.
  KANJIDIC2 (downloaded by T-2-05 into content-src/kanjidic/) only as kanji-meaning fallback and for readings.
- The English GSR clone (content-src/gsr-en/) only has jisho.js left (publisher takedown).

## Google OAuth (Phase 5)
- The user's OAuth Web client ID is in the git-ignored `.env.local` as `VITE_GOOGLE_CLIENT_ID`. It is public, not a
  secret. Phase 5's design decides how CI gets it (ask the user if a GitHub repo setting is needed). The user was
  reminded to authorise the origins `http://localhost:5173` and `https://alexandre-charreton.github.io`.

## Environment notes
- git pushes use the Windows certificate store (`http.sslBackend=schannel`, repo config); `gh` is not installed.
- Local Playwright runs are capped at 2 workers (loopback stalls on this PC, Avast suspected; ADR-003); a single
  connection-reset failure that passes on re-run is that known issue.
- Running `npx vitest` directly fails here (ADR-003 drive letter); use `npx tsx tools/run-vitest.ts run …`.

## Notes for later tickets / the final PO review
- T-2-04: expression rule counts only ASCII `.`/`!`/`?` as sentence endings (as ticketed), not `。！？` — PO to confirm
  in the final review. `cleanText` turns U+3000 into an ASCII space.
- T-2-04 note on `PackBuildError.ref`: done in T-2-08 (the CLI prints message and ref).
- T-2-03: no per-file coverage threshold for tools/lib/apkg-reader.ts (95.9 % now); add one if wanted.
- T-2-05: readings with no `|` are on'yomi (the fork's own quiz code says so; KANJIDIC2 cross-check agrees) — settled.
- T-2-01 parser wording: a damaged pack with one problem reads "(1 problems found)" (seen in T-2-11). Fix the plural if the
  PO agrees.
- T-2-12: Japanese uses a device mincho (no web font). Windows lacks Yu Mincho by default; ask the user at the demo
  whether the PC font is fine.
- Phase 2 close: Vite warns that the app chunk is > 500 kB (532 KB with zod for the in-browser pack check; the project
  limit is 1 MiB). Code-split the import screen later if the size grows.
- e2e flake: the local test server sometimes resets a connection (`net::ERR_CONNECTION_RESET`), which fails the
  console-error fixture (seen in T-3-03 on pixel7 `content.spec.ts`; passed on rerun). If it becomes frequent, find the
  cause in `tests/e2e/server.ts` (systematic-debugging) instead of retrying.
- T-3-06: a meaning distractor is refused when any one of its senses equals a sense of the answer, which is stricter than
  ADR-012 §3's whole-text wording. It's safer for R33; PO to confirm.
- T-3-08: R39 "once unlocked, stays unlocked" needs stored state and is left to Phase 6. `itemsLeftToUnlock` only
  counts.
