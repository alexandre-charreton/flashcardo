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
- Phase 2 (content pipeline, tickets T-2-01 … T-2-13 in docs/tasks/):
  - T-2-01 … T-2-04: dev-done, pushed (last push 0420a9e; CI for 593d762 green; 0420a9e to verify).
  - Design updates for the French GSR source: applied and pushed (ae51f21).
  - **T-2-05: in progress, uncommitted.** Read its "Progress note (paused 2026-12-19)". Code is kept (decisions
    2026-12-20); write the remaining tests and prove each can fail by breaking the code it covers.
  - Then T-2-06 (needs 04+05), T-2-07, T-2-08, T-2-09 … T-2-13 in `depends-on` order.
- Phases 3–7: not started.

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
- T-2-04: `PackBuildError.message` is only the reason; the note id is in `.ref` → T-2-08's CLI must print both.
- T-2-03: no per-file coverage threshold for tools/lib/apkg-reader.ts (95.9 % now); add one if wanted.
- T-2-05: open check — readings format of a fork kanji with no on'yomi. If such values have no `|`, the parser would take
  kun'yomi as on'yomi → revise ADR-007 / T-2-05 before finishing. Run the counts-only probe first.
