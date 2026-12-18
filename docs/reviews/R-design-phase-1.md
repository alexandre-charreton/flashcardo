# R-design-phase-1 — PO review of the Phase 1 (Skeleton) design

Date: 2026-12-18 · Reviewer: product-owner · Reviewed: `docs/architecture.md` (Phase 1 design), ADR-001 … ADR-005,
`docs/tasks/T-1-01.md` … `T-1-08.md`, against `docs/requirements.md` §17 (US-1.1 … US-1.7) and `docs/po/decisions.md`
(Q-20 … Q-23, repository `alexandre-charreton/flashcardo`, app address https://alexandre-charreton.github.io/flashcardo/).

## Verdict: Changes requested (small; no user question needed)

The design covers every Phase 1 acceptance criterion with a named test or a demo-checklist step, and the tickets are
testable and correctly ordered (strict chain T-1-01 → … → T-1-08, each with `npm run check` in its DoD). The changes below
follow from the PO decisions on the architect's §9 notes (criteria wording clarified in §17, ids unchanged, change log
updated) and from three gaps found in review. All are within the PO's authority. **Nothing waits for the user.** The
architect can update the tickets, and development can start with T-1-01 once changes 1–6 are made.

## Coverage table

Ticket = where the evidence is built. "Demo #n" = row n of the T-1-08 demo checklist.

| Criterion | Ticket | Test (title start) or demo | ok? |
|---|---|---|---|
| US-1.1.1 (auto, demo) | T-1-03 | unit `US-1.1.1: the home page shows the title…`; e2e `US-1.1.1: opening the app address shows Hello Flashcardo…`; Demo #3 (Chrome + Edge on PC, Chrome on phone) | ok |
| US-1.1.2 (auto) | T-1-03 | e2e `US-1.1.2: the window title reads Flashcardo` | ok |
| US-1.1.3 (auto) | T-1-03, T-1-07 | e2e `US-1.1.3: all text is visible without horizontal scrolling`, `US-1.1.3: the page does not need zooming` — **missing: the same check with the update banner visible** (change 3) | gap |
| US-1.1.4 (auto) | T-1-03 | e2e `US-1.1.4: the home page shows no error…` + auto fixture `consoleErrors` on every e2e test | ok |
| US-1.1.5 (auto) | T-1-03, T-1-06 | e2e `US-1.1.5: every file the home page loads is served under /flashcardo/`, `…not served at the site root`, `…manifest start page, scope and icons are all under /flashcardo/`, `…every file the installed app needs…`, `…offline, the app starts at /flashcardo/` | ok |
| US-1.2.1 (demo) | T-1-08 | Demo #5 | ok |
| US-1.2.2 (demo) | T-1-08 | Demo #6 | ok |
| US-1.2.3 (demo) | T-1-08 | Demo #7 (Chrome, then Edge) | ok |
| US-1.2.4 (auto) | T-1-06 | unit `US-1.2.4: every manifest icon exists as a PNG…`, `…phone-size, a large and a maskable icon`; e2e `US-1.2.4: the page links the web app manifest`, `…names the app Flashcardo and opens standalone…`, `…every manifest icon is served as a PNG…`, `…a service worker controls the app…` | ok |
| US-1.2.5 (auto) | T-1-06 | unit `US-1.2.5: the icon sources are geometric SVG…`, `US-1.2.5: the favicon is the icon source`; originality checked by eye by the PO in the T-1-06 review (the 3 PNGs) | ok |
| US-1.3.1 (auto, demo) | T-1-06 | e2e `US-1.3.1: after one online visit the app opens offline from its address`, `…a reload while offline shows the home page`; Demo #8 | ok |
| US-1.3.2 (auto) | T-1-06, T-1-07 | e2e `US-1.3.2: opened offline, the app shows no error and the version label last loaded online`, `US-1.3.2: offline after an update, the app shows the newer label…` | ok |
| US-1.3.3 (demo) | T-1-08 | Demo #8 (both devices, icon and address) | ok |
| US-1.4.1 (demo) | T-1-05, T-1-08 | unit `US-1.4.1: the deploy check …` (5 tests), workflow `US-1.7.4, US-1.4.1: a deployment waits…`; Demo #2 (log "Served commit … n s after the push", n ≤ 900) | ok |
| US-1.4.2 (auto, demo) | T-1-07 | unit `US-1.4.2: while the app stays open it checks … every hour`, `…foreground…`, `…network coming back…`, `…no check runs at start`, `…browserUpdateEnv…`; component `US-1.4.2: the banner reads "Update available"…`, `…keeps showing the running version label…`; e2e `US-1.4.2: opening the app online…within 1 minute`, `…returning to the foreground…`, `…network coming back…`; Demo #9 | ok |
| US-1.4.3 (auto, demo) | T-1-07 | component `US-1.4.3: tapping Update calls the update action once…`; e2e `US-1.4.3: tapping Update reloads once and shows the new version label within 10 seconds`; Demo #10 | ok |
| US-1.4.4 (auto) | T-1-07 | component `US-1.4.4: tapping Later calls the later action`; e2e `US-1.4.4: tapping Later closes the banner and keeps the old version`, `US-1.4.4: after Later, the next app open shows the banner again or runs the new version` — **missing: the clarified clause "no banner again on foreground return in the same session"** (change 2); Demo #11 (optional) | gap |
| US-1.4.5 (auto) | T-1-07 | unit `US-1.4.5: overlapping triggers…`, `US-1.4.5: stop removes…`; e2e `US-1.4.5: the app never reloads or changes version on its own`; DoD grep for `location.reload`/`skipWaiting` | ok |
| US-1.4.6 (auto) | T-1-07 | component `US-1.4.6: with no newer version the home page shows no banner`; e2e `US-1.4.6: with no newer version deployed, no banner appears` | ok |
| US-1.4.7 (auto) | T-1-07 | unit `US-1.4.7: offline, no check is made`, `US-1.4.7: a failed check is swallowed…`; e2e `US-1.4.7: offline, the app runs the last version it loaded…` | ok |
| US-1.4.8 (demo) | T-1-08 | Demo #9, #10 — procedure for the demo release to be fixed (change 5) | gap |
| US-1.5.1 (auto) | T-1-04 | unit `US-1.5.1: the label shows the version number and the build date and time in UTC`, `…leading zeros…`, `…"unknown date"`; e2e `US-1.5.1: the home page shows the label of the deployed build`, `US-1.5.1: version.json describes the deployed build` | ok |
| US-1.5.2 (auto) | T-1-04 | unit `US-1.5.2: two builds from two different pushes have different labels`, `US-1.5.2: shortCommit…`; e2e `US-1.5.2: two deployments show different version labels` | ok |
| US-1.5.3 (demo) | T-1-08 | Demo #4 | ok |
| US-1.6.1 (auto) | T-1-02 | unit `US-1.6.1: …` (5 rule tests) and `US-1.6.1, R24: this repository contains no content-src, content pack or deck file` | ok |
| US-1.6.2 (auto) | T-1-02, T-1-05 | unit `US-1.6.2: a commit that force-adds…`, `…stays a violation after a later commit deletes it`, `…staged but uncommitted deck file…`, `…guard command exits 1…`, `…exits 0…`; workflow `US-1.6.2, US-1.7.3: the deploy job runs only after the checks pass…` | ok |
| US-1.6.3 (auto) | T-1-05 | unit `US-1.6.3, R24: a clean build … passes` + 7 rule tests; e2e `US-1.6.3, R24: both e2e deployments pass the published-app check`; PO reads the app's visible strings in each UI ticket review | ok |
| US-1.6.4 (PO) | every ticket | PO review of every `docs/` file and `README.md` added or changed; Demo #13 | ok |
| US-1.6.5 (auto) | T-1-02 | unit `US-1.6.5: …` (4 tests); "synthetic" checked by the PO in reviews | ok |
| US-1.7.1 (auto) | T-1-01, T-1-02, T-1-03 | unit `US-1.7.1: npm run check chains lint, typecheck, unit tests and e2e tests…`, `…lint runs ESLint…`, `…typecheck builds every TypeScript project…`, `…e2e tests run in a phone-sized and a desktop-sized window`, `…test:e2e builds the two e2e deployments…` | ok |
| US-1.7.2 (demo) | T-1-05, T-1-08 | workflow `US-1.7.2: the checks run on a push to any branch`, `US-1.7.2: the CI job runs the content guard and npm run check`; Demo #1 — wording must match the clarified criterion (change 4) | gap |
| US-1.7.3 (now auto) | T-1-05 | workflow `US-1.6.2, US-1.7.3: the deploy job runs only after the checks pass, and only for pushes to main`, `US-1.7.3: the Pages artifact is uploaded only after the checks and the build succeeded`; T-1-08 parser guard must expect it (change 1) | gap |
| US-1.7.4 (demo) | T-1-05, T-1-08 | workflow `US-1.7.4, US-1.4.1: …`; Demo #2 | ok |
| US-1.7.5 (PO + auto) | T-1-08 | unit `US-1.7.5: every (auto) criterion of Phase 1 is cited…`, `…the expected (auto) criteria`, `…the parser reads criteria markers…`; PO ticket reviews list the test per criterion | ok |
| US-1.7.6 (PO) | every ticket | PO check of `git log origin/main` in each review; Demo #14 — must allow the approved demo release (change 5) | gap |
| D1, D2, D4, R24 | T-1-01 … T-1-07 | covered through the US-1.x criteria above (R24 cited in T-1-02 and T-1-05 test titles) | ok |

**Scope check.** No unrequested product scope. The extras the design adds are support for requested criteria or are not
visible to the user, and they are accepted: `version.json` (deploy evidence, US-1.4.1), the commit id in the label (decision
#4 below), `README.md` (public repo landing text, checked under US-1.6.4), `workflow_dispatch`, the `Clock`/`Rng` types
(CLAUDE.md rule), the manifest description "Japanese flashcards with spaced repetition" (text written for the app). The home
page shows only the title, the label and, when needed, the update banner, as §17 requires.

## Decisions on the architect's notes (architecture.md §9)

1. **15 minutes (US-1.4.1)** — Accepted as designed: every deployment is measured, and the `deploy` job goes red after
   15 minutes. At the demo, the run checked in Demo #2 must show n ≤ 900 s. If it does not, the PO checks GitHub's status
   page. A breach caused by a GitHub incident is retried once with the next push. A repeated breach fails the criterion.
2. **1 minute (US-1.4.2)** — Accepted. "Keep it open for one hour" is proven by the fake-clock unit test. A backgrounded app
   checks when it comes back to the foreground. That is the case the criterion names.
3. **"Later" (US-1.4.4)** — Confirmed. Within the same session, the banner does not come back after "Later" when the app
   returns to the foreground (no nagging). It comes back on the next app open, or when an even newer version arrives. Chrome
   starting the new version silently on the next open is allowed. The clause is now written into US-1.4.4, so it needs a test
   (change 2). Noted for Phase 4: the user may keep the installed app in Android's recent apps for days and then not see the
   banner again until a newer push. Phase 4 will review this together with the banner's position during sessions (it must
   not cover answer buttons or the timer bar).
4. **Label with the commit id (US-1.5.1)** — Accepted. US-1.5.1 now reads "version number, build date and time (UTC) and the
   7-character commit id", e.g. `v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1`. It serves the story's goal ("report problems
   precisely") and is needed for US-1.5.2. T-1-04 already matches.
5. **Installability (US-1.2.4)** — Accepted: the declared-requirements tests plus the real install at the demo (US-1.2.1–3).
6. **Original icon (US-1.2.5)** — Accepted. The PO checks the three PNGs by eye in the T-1-06 review.
7. **Published-app heuristic (US-1.6.3)** — Accepted. The PO's review stays the final check of the app's visible strings.
   Phase 2: the kana budget may be raised by an ADR for the built-in kana chart, which the app writes itself (not copied
   text). The PO reviews that ADR. The kanji budget stays at 50 unless a later phase's ADR justifies a change, and the PO
   reviews that ADR too.
8. **Synthetic fixtures (US-1.6.5)** — Accepted (manifest test + PO review).
9. **Chromium in automated tests** — Accepted. Real Edge and real Android Chrome are checked at the demo (Demo #3, #5–#10).
10. **"Without zooming" (US-1.1.3)** — Accepted as designed. The same check must also run with the banner visible
    (change 3).
11. **Demo push "Phase 1 demo: v0.1.1"** — **Allowed, with conditions.** It is compatible with Q-23: the user's intent is
    that only reviewed work reaches the devices, and the demo gate itself requires a push with a new label. Conditions, now
    written into US-1.7.6: (a) it is the only non-ticket commit on main in Phase 1; (b) it changes only the version number
    (`package.json` and `package-lock.json` version fields, e.g. `npm version 0.1.1 --no-git-tag-version`); (c)
    `npm run check` passes on it; (d) the PO approves its diff in writing in `docs/reviews/R-phase-1-demo-release.md`
    before the push; (e) it is pushed only after Demo #3–#8 are done on both devices, so that both run 0.1.0 when the
    update arrives.
12. **"Any branch" (US-1.7.2)** — Accepted. The workflow test proves the trigger on `'**'`, and the demo shows it on main.
    US-1.7.2 now says it applies from the push that adds the checks onwards. The Phase 0 commit `f5bdc5b` and the
    T-1-01 … T-1-04 pushes predate the workflow and will show no check.
13. **Later phases** — Noted, not decided now: (a) whether Settings sync between devices goes to Phase 4 refinement (a
    user question then); (b) a stored unlock event for R39 is fine and goes to the Phase 6 review; (c) the content-pack size and
    the Drive transfer go to the Phase 5 refinement (reading pictures from Q-8, grammar explanations from Q-19).
14. **TypeScript 6.0.3** — No product impact. No PO opinion.
15. **US-1.7.3 evidence** — Structural evidence accepted. US-1.7.3 is changed from (demo) to **(auto)**, proven by the two
    workflow-structure tests of T-1-05. Failing main on purpose is not allowed (it breaks US-1.7.6), and a throwaway branch
    proves nothing about main, so neither is done. At the demo the PO also shows any red run of Phase 1 whose deploy was
    skipped, if one occurred.

**Extra PO note (no architect change).** The T-1-01 commit is pushed before the repository guard exists (T-1-02). The
history so far (`f5bdc5b`) was audited in this review: it contains no `content-src/`, content pack, Anki file or media path.
In the T-1-01 review, the PO runs the same audit (`git ls-files` + `git log --name-only` against the ADR-004 rules) before
acceptance. From T-1-02 on, the guard does this.

## Required changes (for the architect)

1. **T-1-08, parser guard test**: US-1.7.3 is now `(auto)`. The test `US-1.7.5: the Phase 1 stories have the expected (auto)
   criteria` must expect **23** ids (add US-1.7.3). Demo checklist row #12 becomes "PO, evidence: the two T-1-05 workflow
   tests named `US-1.6.2, US-1.7.3: …` and `US-1.7.3: …` pass, plus any red Phase 1 run with deploy skipped, if one occurred".
2. **T-1-07, new e2e test** for the clarified US-1.4.4:
   `US-1.4.4: after Later, returning to the foreground does not show the banner again in the same session`. Deploy B,
   banner, tap "Later", then `bringToForeground` and wait for the new `/flashcardo/sw.js` request (as in the US-1.4.6 test),
   then a short wait with a comment. Expected: no banner, label A, 0 navigations.
3. **T-1-07, new e2e test** for US-1.1.3 with the banner visible (both projects):
   `US-1.1.3: with the update banner visible, all text and both buttons stay visible without horizontal scrolling`.
   `expectNoHorizontalOverflow(page, 'h1, p, button')`. The banner's box must not overlap the title or the version label.
   Each button must be at least 44 × 44 px (T-1-07 step 4).
4. **T-1-08, demo row #1 (US-1.7.2)**: "Every commit pushed **from the T-1-05 push onwards** shows a green check (or red
   cross) with the 'Quality gate' job. Earlier commits predate the workflow." Also state in T-1-05's dev-report note that its
   push is the first one that runs CI.
5. **T-1-08, demo rows #9 and #14**: replace "With the PO's approval (design review note 11)" with the procedure of decision
   11 (a)–(e), including the written PO approval in `docs/reviews/R-phase-1-demo-release.md` before the push, and the order
   "only after rows #3–#8 are done on both devices". Row #14 must accept that single commit as the only non-ticket commit
   on main.
6. **architecture.md §9**: add one line pointing to this review for the decisions on notes 1–15. Keep the notes as they
   are, as a record.

## Round 2 (2026-12-18)

Verified each change in the files:

| # | Change | Where checked | ok? |
|---|---|---|---|
| 1 | 23 (auto) ids incl. US-1.7.3; row #12 = the two T-1-05 workflow tests | T-1-08 tests section, demo row #12, front-matter | ok |
| 2 | `US-1.4.4: after Later, returning to the foreground does not show the banner again in the same session` | T-1-07 e2e list (waits for the new `sw.js` request, then asserts no banner, label A, 0 navigations) | ok |
| 3 | `US-1.1.3: with the update banner visible, …` (overflow, no overlap with `h1` / `version-label`, 44 × 44 px buttons) | T-1-07 e2e list, front-matter now cites US-1.1.3 | ok, but see change R2-1 |
| 4 | Demo row #1 counts commits from the T-1-05 push onwards; T-1-05 dev-report note says its push is the first with CI | T-1-08 row #1, T-1-05 step 4 | ok |
| 5 | Demo release procedure (a)–(e) in row #9; row #14 accepts only that commit | T-1-08 rows #9, #14 | ok |
| 6 | §9 "Resolved" line; §4.5 and ADR-005 aligned with the "Later" and label decisions | architecture.md §9 and §4.5 diagram, ADR-005 "Version and label", "What the user sees", "Alternatives" | ok |

### Verdict: Changes requested (one editing defect)

1. **T-1-07, test list (lines 166–171)**: an edit split the steps of the US-1.3.2 test. The entry
   `US-1.3.2: offline after an update, the app shows the newer label it loaded online` now has no steps, and its steps
   `(deploy B → banner → Update → label B → goOffline → new page → label B)` trail the new US-1.1.3 entry. With those steps
   attached, the US-1.1.3 test would be wrong. Move the parenthesis back to the US-1.3.2 entry, so that the US-1.1.3 entry ends
   at "…at least 44 × 44 px)".

Once this is fixed, the design is **Accepted** with no further PO round. The orchestrator may check this one fix itself and
start T-1-01.

## Round 2 — fix verified by the orchestrator (2026-12-18)
The detached step list "(deploy B → banner → Update → label B → `goOffline` → new page → label B)" was moved back to the
`US-1.3.2` entry in docs/tasks/T-1-07.md; the `US-1.1.3` entry now ends with its own steps only. Per the PO's round 2
note, the design is **Accepted**.
