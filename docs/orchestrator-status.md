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

## Where we are (2026-12-21)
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
- Phase 4 (core UI): **done**. Design `aebbe3b` (architecture §13, ADR-014 study storage and services, ADR-015 session
  runtime, timer bar, dark mode), tickets T-4-01 … T-4-08 dev-done and pushed, CI green. The Home tiles, Settings (dark
  mode), the question view with its timer bar, and the Revision, Quiz and Learning sessions. End-to-end flows are in
  `tests/e2e/study.spec.ts`; a traceability test checks that every Phase 4 rule is cited by a UI-level test.
  - Phase close: /code-review (high) on aebbe3b^..937a537 gave 4 findings, all fixed test-first in "Phase 4 review
    fixes" (`26570de`): Again / Learn more planned from stale events while a write was pending; an answer could be stored
    while its session start was not; the frozen timer bar showed "1 s" after a time-out; a pool whose items can make no
    question showed an empty "0 of 0" result.
- Phase 5 (sync): **done**. Design `7fa40e3` (architecture §14, ADR-016 Drive protocol, ADR-017 Google sign-in, runtime
  and CSP), tickets T-5-01 … T-5-07 dev-done and pushed, CI green. Decisions 2026-12-20: client id from the repository
  variable `VITE_GOOGLE_CLIENT_ID`; engine settings sync (newest save wins), the theme stays per device. The two-device
  e2e flows are in `tests/e2e/sync.spec.ts` (fake Google in `tests/e2e/fake-google.ts`).
  - Phase close: /code-review (high) on 7fa40e3^..cad73f5 gave 8 findings, all fixed test-first in "Phase 5 review
    fixes" (`e9bfd53`): a failed state write left the controller stuck on "Syncing…"; the open Settings form wrote old
    values back after a sync; the first Connect tap could have its popup blocked (GIS not preloaded); a failed connect
    showed a never-connected device as connected; a Disconnect during a popup or a run was undone; the CSP blocked the
    token revoke; duplicate Drive file names split the devices; custom settings from before Phase 5 were never sent.
  - Security review: `docs/reviews/security-phase-5.md` (done by hand; no open finding).
- Phase 6 (Reading): **done**. Design: architecture §15, ADR-018 (reading content: pack schema v2, safe node tree,
  blanks, pictures), ADR-019 (unlock and attempt events, grading, screens), tickets T-6-01 … T-6-06 dev-done and
  pushed.
- Phase 7 (Grammar & polish): **done**. Decisions 2026-12-20 (decisions.md "Phase 7: grammar options and scope"):
  grammar options as authored (2–6, R30 amended), grammar only (no stats screen, no JSON backup), the point's name is
  the grammar-index section heading (R52.4.1 amended). Design: architecture §16, ADR-020 (grammar content, rich text in
  the domain, pack schema v3), ADR-021 (grammar questions, cue choice, timer, card), tickets T-7-01 … T-7-06.
  - T-7-01 (rich text in the domain, grammar items, pack schema v3, Dexie v5 `grammarPoints`): dev-done. Grammar items
    are in the Lessons pool with no question yet (`buildQuestion` returns null, sessions skip them); Browse, detail and
    the Learn card show the title. `assemblePack` takes optional `grammar` / `grammarPoints` and now hashes the pack id
    from the parsed pack (real pack id unchanged, b843d730…).
  - T-7-02 (grammar extractor): dev-done. Real build: 214 items, 2,222 cues, 4 left out, 125 points, pack v3 4.96 MB
    (id f9e85e9a…). User decision 2026-12-20: a cue may have several correct options (166 cues), any is right; R30
    amended, `GrammarCue.correct` is a list. 55 titles are shared by several pages: show `ref` beside the title in T-7-05.
  - T-7-03 (engine: `grammar-cue` format, rich face, cue choice, `lastCue`, `correctIndexes`): dev-done. Minimal UI so a
    grammar answer is graded right; T-7-04 wires `lastCueOf`, the cue in the answer event, the instruction and the timer.
  - T-7-04 (grammar UI): dev-done. `src/ui/RichText.tsx` (moved from `reading/ReadingBody.tsx`), the page instruction and
    pictures in `QuestionView`, the doubled timer, `cueMemory.ts`, `recorder.answer(itemId, outcome, cue?)`,
    `GrammarCard.tsx` (pure view + `GrammarLearnCard` loader, reusable by the item detail in T-7-05).
  - T-7-05 (Browse row with the book page, item detail with the card's content, counts): dev-done.
  - T-7-06 (e2e grammar flow, accessibility checks, PHASE_7_RULES, timings, real pack): dev-done. Fixed on the way: no `h1`
    in sessions, clipped focus outlines in Browse, `bookRef` dropping part letters (new real pack id b2ebb1de…), cue text
    too large. The user must import the rebuilt pack again.
  - Phase close: /code-review (high) on da6d775^..1135e54 gave 4 findings, all fixed test-first in "Phase 7 review fixes":
    a card or question could open scrolled down, out of view while its time ran (`useScrollToTop`); and three silent losses
    in the extractor that are now build errors naming the page (an unclosed `<ruby>`, a `rowspan`, an empty option or cue).
    None of the three occurs in today's source: the real pack is unchanged by them (id b2ebb1de…).
  - T-6-01 (pack schema v2, readings storage): dev-done. `PackInfo.readingCount`; Dexie v4 `readings`; the tree is
    checked by an iterative walk (no recursive zod); `assemblePack` takes optional `readings` (version 1 without
    them).
  - T-6-02 (reading extractor): dev-done. The real build gives 30 readings, blanks 160 / 67 / 3, and 6 pictures
    (`content-src/build/`, git-ignored).
  - T-6-03 (reading events, states, grading): dev-done. `src/domain/reading.ts`, `readingGrade.ts` (takes a structural
    `GradableBlank`: the domain may not import `src/content`); both event kinds in the sync schema.
  - T-6-04 (reading screen `#/reading/:id`): dev-done. `useReadingData` loads states; `lockText` already exists.
  - T-6-05 (Reading tile, New reading, Redo, Browse → Reading, unlock recording): dev-done.
  - T-6-06 (e2e reading flows, PHASE_6_RULES, real pack check: 30 readings render on both sizes): dev-done.
  - Phase close: /code-review (high) on 2b09f97..4c944ae gave 2 findings in the extractor, both fixed test-first in
    "Phase 6 review fixes": a blank or picture inside `<ruby>` or dropped markup was lost (now a build error naming the
    page), and a `placeholder` flag's text was dropped (now the blank's hint, as genki.js shows it). The real pack is
    unchanged by both (same pack id b843d730…).

- Final review by the product owner: **done**, `docs/reviews/R-final.md` (52 rules met, 5 partly, 0 not met; 7 changes
  requested). All 7 corrections are made, test-first; the table at the end of that file has the evidence. New in the
  code: `KanjiItem.alsoRead` and pack schema v4 (ADR-012 §6), the scroll box of a grammar instruction (ADR-021 §5),
  `src/ui/reading/unlocks.ts`. Real pack rebuilt: id `46f19a88…`.

- Phase 8 (scores set by hand, user request after the demo, R53): **done**. Design: architecture §17, ADR-022. T-8-01
  (`scoreSet` event, sync, `src/ui/scores/changeScores.ts`) and T-8-02 (`#/scores/:category`, linked from Settings).
  - Sync trap for later work: a new event kind must raise `EVENT_KINDS` in `src/sync/engine.ts` (ADR-022 §4).
  - Phase close: /code-review (high) on 64db2da..ced11f7 gave 5 findings, all fixed test-first in "Phase 8 review fixes": a
    confirmation that came back uninvited, items out of the list still changed after a synced pack, long titles squeezing the
    text, a reset that could lock an open reading, a change undone by a device whose clock is ahead.

## Next session: start here
1. The final demo with the user (list in `docs/reviews/R-final.md`, "For the final demo"). Tell them that the stats screen
   and the JSON backup were scoped out by their decision (2026-12-20) and that Home still says "Hello Flashcardo".
   Done so far (2026-12-21): Google Drive connects on the PC and on the phone; fonts are fine on both (Q-25 answered).
   Known limitation, accepted by the user: Google's sign-in window stays white when the app is opened from its Firefox
   home screen shortcut on the phone; it works from the normal web page (ADR-017, Consequences).
2. **For the user**: first update the app on each device, then import the rebuilt `content-src/build/content-pack.json`
   (schema v4: an older app version refuses it; progress is kept). The repository variable `VITE_GOOGLE_CLIENT_ID` is set
   (2026-12-21) and the live build contains it; signing in works on the live app.

Phase 4 pieces for reference: storage `src/data/progressRepository.ts` (+ Dexie and memory versions; Dexie v2 tables
`events`, `local`); services in `src/ui/appContext.tsx` (progress, clock, rng, newId, theme); session code in
`src/ui/study/` (recorder, useStudyData, useSessionSetup, QuestionPlayer / useQuestionRunner, TimerBar, PracticeScreen,
LearnScreen). Test helpers: `tests/support/study-services.ts`, `memory-progress.ts`, `kana-answers.ts`, `questions.ts`,
`tests/e2e/study-helpers.ts`.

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
- Faster check on this PC (T-7-06): run guard, lint, typecheck and unit tests at the same time (about 25 s), then e2e alone.
  Unit tests beside e2e made a git test of `guard.test.ts` pass its 20 s limit.
- Loopback stalls can also hit page loads after the warm-up (seen: a 50 s reload in the first test of both workers). Keep
  page loads in e2e tests few: use hash navigation, not `page.reload()`, when a fresh load is not what is tested.
- Running `npx vitest` directly fails here (ADR-003 drive letter); use `npx tsx tools/run-vitest.ts run …`.

## Notes for later tickets / the final PO review
- (Settled in R-final.md: T-2-04, T-2-01, T-3-06; T-2-12 is Q-25.)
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
- e2e flake (resolved in T-5-07): the first test of each worker sometimes failed with `net::ERR_CONNECTION_RESET`
  (T-3-03, T-5-06, T-5-07, always `content.spec.ts`, which runs first). Cause: the first loopback connections of a newly
  launched Chromium on the dev PC stall for about 10 s and sometimes reset; later ones are fast. The per-worker `warmUp`
  fixture in `tests/e2e/fixtures.ts` takes that stall before any test and prints `e2e warm-up: … ms` when it is slow
  (ADR-003). A 10 s stall can still hit a later test (seen once, it passed). If a reset shows up in a later test, look
  again.
- T-3-06: a meaning distractor is refused when any one of its senses equals a sense of the answer, which is stricter than
  ADR-012 §3's whole-text wording. It's safer for R33; PO to confirm.
- T-3-08: R39 "once unlocked, stays unlocked" needs stored state and is left to Phase 6. `itemsLeftToUnlock` only
  counts.
- Phase 4: settings and the theme are per device for now (Dexie `local` table, `localStorage` for the theme). Phase 5
  decides whether settings sync.
- Phase 4: the Reading tile is a placeholder ("Readings come in a later version.", disabled buttons) until Phase 6.
- Phase 4: `testTimeout: 30_000` in vite.config.ts, because the questions property tests take up to 10 s under a full
  parallel run (about 2 s alone).
- Phase 4 test patterns: component tests fake setTimeout, rAF, Date and performance, and stub a `jest` global
  (`advanceTimersByTime`) so Testing Library's `findBy` works with fake timers. e2e flows use `page.clock.install` plus
  `pauseAt`, and sample the timer mid-second (frames).
- T-4-08: R46 is proven end to end with the Learning size (a Quiz size check needs more learned items than one Learning
  session gives); the Quiz size is proven in `PracticeScreen.test.tsx`.
- Known console message, harmless: "Applying inline style violates … style-src 'self'" comes from Google's sign-in script,
  which adds styles for its own button. The app does not use that button, so the CSP stays strict.
