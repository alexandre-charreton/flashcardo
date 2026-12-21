# Final review — all phases (0 to 7) against requirements v1.0

Reviewer: Product Owner, 2026-12-21. Reviewed state: `main` at `9d429a7` (the live build reports the same commit).
Replaces the per-ticket reviews of Phases 2–7 (decisions.md, 2026-12-19 fast track).

## Verdict: **Changes requested**

The app does what the frozen requirements ask, with one real rule violation (R27) and a few smaller gaps. Of 57 rules
(R1–R52, D1–D5): **52 met, 5 partly met, 0 not met**. There are 7 required changes: 1 must, 3 should, 3 could.
Nothing found puts stored progress at risk. After changes 1 to 4, the app is ready for the final demo.

## What I ran
| Check | Result |
|---|---|
| guard, lint, typecheck, `npm run test:unit` | all exit 0; 97 files, 710 tests passed; 95.4 % statements |
| `npm run test:e2e` | exit 0; 140 passed, 6 skipped (by design) |
| Real pack (private, id b2ebb1de…), read by the app's own check | accepted; 317 kanji, 1,809 words and expressions + 214 grammar items = 2,023 Lessons items, 30 readings, 125 grammar points |
| Engine on the real pack, every item, several seeds | about 7,000 word, kanji and kana questions: all have 4 options, none has two options with the same text |
| Kanji → reading on the real pack, checked against KANJIDIC2 | **178 of 18,960 questions offer a valid reading of the prompt kanji as a wrong option** (change 1) |
| Layout of the 214 grammar questions (one cue each), Pixel 7 (412 × 839) and 1280 × 800 | phone: no option fully visible on 8 items, some option below the fold on 26; PC: 0 and 5 (change 2) |
| Screens on the phone size with the real pack: Home, Quiz, Learn card, Reading, Browse, Settings | looked at one by one; one wording fault (change 4) |
| Search of 16,500 strings of the private pack in the 417 tracked text files | no match (R24, US-1.6) |

Not checked, because it needs the user's devices or Google account: installing on the phone, a real Google sign-in and a
real two-device sync. They belong to the final demo (see the end).

## Rules
Test files are under `tests/unit/` unless they start with `e2e/`. Titles are shortened where a unique start is enough.
I read the tests and the code behind them.

| Rule | Evidence | Verdict |
|---|---|---|
| D1 | every e2e flow runs in the `pixel7` and `desktop` projects; real devices at the demo | met |
| D2 | built and checked on the user's PC; `US-1.2.4` (e2e/install.spec.ts) | met |
| D3 | `D3: Kanas learned on device A show as learned on device B after Sync now` (e2e/sync.spec.ts, stand-in Google); sync/engine, controller, driveAdapter tests. The client id is now in the live build; a real sign-in is for the demo | met |
| D4 | `US-1.4.2` … `US-1.4.7` (e2e/update.spec.ts); the live site serves `9d429a7` | met |
| D5 (relaxed) | interface texts read in the code: English; `R26: French meanings from the fork are kept as is` (tools/pack/kanji.test.ts) | met |
| R1 | `R1: the home page shows the four categories …` (ui/HomeScreen.test.tsx); `R1, R51` (e2e/study.spec.ts) | met |
| R2 | `R2, R4: a tile shows known / total …` (ui/HomeScreen.test.tsx) | met |
| R3 | `R3, R51: a tile shows the time since the last session …` (ui/HomeScreen.test.tsx); `R3: the Reading last activity …` (domain/reading.test.ts). See change 6 | met |
| R4 | `R4: an item is known from score 8` (domain/score.test.ts) | met |
| R5 | behaviour proven by the R25 tests, but **no test title cites R5** (change 3) | partly met |
| R6 | behaviour proven by the R26 and R27 tests, but **no test title cites R6** (change 3) | partly met |
| R7 | behaviour proven by the R28–R31 tests, but **no test title cites R7** (change 3) | partly met |
| R8 | `R8, R39, R42: a reading unlocks after its lessons are learned …` (e2e/reading.spec.ts) | met |
| R9 | `R9: each blank is a typed Japanese field` (ui/ReadingScreen.test.tsx) | met |
| R10 | `R10, R48: a Kanas Learning session runs …` (e2e/study.spec.ts) | met |
| R11 | `R11: Revision asks only learned items whose score is below 10` (domain/pools.test.ts) | met |
| R12 | `R12: Quiz asks every learned item, perfect scores included` (domain/pools.test.ts) | met |
| R13 | `R13: a Revision answer, right, wrong or timed out, changes no score` (ui/PracticeScreen.test.tsx) | met |
| R14 | `R14: quiz answers add 1 for correct and remove 2 for wrong` (domain/progress.test.ts); `R12, R14, R15` (e2e/study.spec.ts) | met |
| R15 | `R15: a Quiz time-out counts as wrong (−2) and is stored as a time-out` (ui/PracticeScreen.test.tsx) | met |
| R16 | `R16: the score stays between 0 and 10` (domain/score.test.ts) | met |
| R17 | `R17: in Revision an item with score 7 or less is 3 times as likely …` (domain/pools.test.ts, 20,000 draws) | met |
| R18 | `R18: an item last asked 5 sessions ago is no longer recent` (domain/progress.test.ts); `R18, R44` (ui/PracticeScreen.test.tsx) | met |
| R19 | `R19: Japanese to meaning` (domain/questions.test.ts) | met |
| R20 | `R20: meaning to Japanese` (domain/questions.test.ts) | met |
| R21 | `R21: kanji to reading` (domain/questions.test.ts); `R21: the reading format appears …` (domain/formats.test.ts) | met |
| R22 | `R22: the bar is green above 75 % left …` (domain/timer.test.ts); `R22: the bar starts green and full …` (ui/QuestionPlayer.test.tsx); e2e/study.spec.ts. The bar is fixed at the top, so it stays visible when the page scrolls | met |
| R23 | `R23: a lower score always gives more time` (domain/timer.test.ts) | met |
| R24 | `US-1.6.*` tests, tools/guard.test.ts, `R24: the content pack imported on device A …` (e2e/sync.spec.ts); my string search above | met |
| R25 | `R25: the table has 228 items …`, rōmaji, order (content/kana.test.ts); `R25: kana wrong options come from the same script …` (domain/distractors.test.ts) | met |
| R26 | `R26: kanji come from the readings pages in lesson order …`, `R26: the build fails when the number of kanji is not the expected one` (tools/pack); real pack: 317, all meanings from the fork | met |
| R27 | formats, hiragana and random reading: `R27: a kanji is asked …` (domain/formats.test.ts). `R27: kanji reading wrong options … never a reading of the prompt kanji` (domain/distractors.test.ts) tests **only the readings Genki teaches**; other valid readings are offered as wrong (change 1) | **partly met** |
| R28 | tools/pack/deck.test.ts and assemble.test.ts (`R28: …`); real pack: 1,240 | met |
| R29 | tools/pack/extra.test.ts (`R29: …`), `R29: within a lesson the deck words come first …` (assemble.test.ts); real pack: 231 + 338 (N-1, decisions.md) | met |
| R30 | domain/grammar.test.ts, ui/GrammarSession.test.tsx, ui/QuestionPlayer.test.tsx (`R30: …`); `R30: a grammar question gets double the time: 24 s, 16 s and 8 s` (domain/timer.test.ts); e2e/grammar.spec.ts. Real pack: 214 items, 2,222 cues, 4 pages left out and named. On the phone, see change 2 | met |
| R31 | `R31: …` (tools/pack/deck.test.ts, extra.test.ts); label: ui/LearnCard.test.tsx | met |
| R32 | `R32: a word listed in two lessons gives two items` (tools/pack/assemble.test.ts) | met |
| R33 | `R33: a wrong option never has the same written form, reading or meaning …`, `R33: for the prompt ji …`, `R33, R35: …` (domain/distractors.test.ts). For kanji, two kanji that share a reading may stand together in a meaning question: neither is right for the prompt, so the rule holds | met |
| R34 | `R34: hints come with the question and never in an option` (domain/questions.test.ts); clean.test.ts, deck.test.ts | met |
| R35 | `R35: verb options show (tr.) or (intr.)` (domain/questions.test.ts); LearnCard.test.tsx | met |
| R36 | domain/writtenForm.test.ts, `R36: furigana is off only in the written form to reading prompt` (domain/questions.test.ts), ui/LearnScreen.test.tsx | met |
| R37 | three `R37` tests in domain/formats.test.ts; real pack: 489 deck words qualify, as F4 | met |
| R38 | tools/readings.test.ts, `R38: the reading shows the passage …` (ui/ReadingScreen.test.tsx); real pack: 30 readings, 6 pictures | met |
| R39 | domain/readingRules.test.ts, domain/reading.test.ts, e2e/reading.spec.ts. "Stays unlocked" has a gap when a new pack arrives before Home or Browse has been shown (change 5) | **partly met** |
| R40 | three `R40` tests in domain/readingRules.test.ts; ui/ReadingScreen.test.tsx | met |
| R41 | `R41: blanks are sorted …` with the 15/16-character limit (tools/readings.test.ts); ui/ReadingScreen.test.tsx; real pack: 160 / 67 / 3 as R41 expects | met |
| R42 | domain/reading.test.ts, ui/ReadingTile.test.tsx, ui/ReadingRoutes.test.tsx, ui/ReadingScreen.test.tsx | met |
| R43 | `R43, R48: at the result screen the new items are learned with score 0` (ui/LearnScreen.test.tsx) | met |
| R44 | three `R44` tests in domain/progress.test.ts; `R44: answers given before "End session" are kept …` (ui/PracticeScreen.test.tsx). A question left open at "End session" is not counted as asked: accepted | met |
| R45 | domain/pools.test.ts; empty-pool messages in ui/PracticeScreen.test.tsx | met |
| R46 | domain/settings.test.ts, ui/SettingsScreen.test.tsx, `R46: a session asks the configured number …` (ui/PracticeScreen.test.tsx), e2e/study.spec.ts, e2e/sync.spec.ts | met |
| R47 | domain/timer.test.ts; five `R47` tests in ui/QuestionPlayer.test.tsx (1.2 s, waits for Continue, time-out) | met |
| R48 | domain/learning.test.ts, ui/LearnScreen.test.tsx, ui/SettingsScreen.test.tsx | met |
| R49 | tools/pack/ruby.test.ts, ui/LearnCard.test.tsx; no audio or picture field of the deck is in the pack | met |
| R50 | domain/distractors.test.ts, `R50: a question has 4 options with exactly one correct …` (domain/questions.test.ts); real pack: always 4 | met |
| R51 | `R51: a tile has a progress bar and the Learn, Revise and Quiz links …` (ui/HomeScreen.test.tsx) | met |
| R52 | ui/LearnCard.test.tsx (52.1–3), ui/GrammarCard.test.tsx (52.4, order checked), e2e/grammar.spec.ts (a long explanation scrolls in its box) | met |

Scope removed by the user and so not missing: the stats screen and the JSON backup (decisions.md, 2026-12-20).

## UX rules
| Rule | Finding |
|---|---|
| Tiles | name, known / total, bar, last activity and buttons on all four; Redo disabled with no finished reading |
| Timer | full-width bar fixed at the top, four colours at 75 / 50 / 25 %, "12 s" countdown rounded up; frozen after an answer |
| Quiz time-out | −2, stored as a time-out, answer highlighted, waits for Continue |
| Feedback | right / wrong / answer marked by colour, border and sign; 1.2 s after a right answer |
| Learn cards | content and order as R52; Next stays reachable |
| Reading | typed fields, automatic and self-marked grading, result in %; nothing recorded when left early |
| Browse | four tabs, kana charts, lesson filter, grammar rows with their book page; one wording fault (change 4) |
| Sync status | off, disconnected, needs a tap, syncing, synced, failed: each has its own text on Home and in Settings |

## Required changes
1. **Must — R27** (decided, Q-13: "another valid reading of the same kanji is never offered as a wrong option").
   Where: `src/domain/distractors.ts` (the kanji reading branch) and the kanji items of the pack, which carry only the
   readings Genki teaches. On the real pack, 20 kanji get a reading as a "wrong" option that KANJIDIC2 lists as valid for
   them (21 kanji–reading pairs, 0.9 % of kanji → reading questions). A learner who knows the kanji well loses 2 points
   for a right answer.
   What: a wrong option must never be any on or kun reading that the public kanji dictionary gives for the prompt kanji.
   The Learn card and the right answer keep showing only Genki's readings. Prove it with a test whose prompt kanji has a
   valid reading that Genki does not teach, and re-run the check on the real pack: 0 cases expected.
2. **Should — R30, with R22.** Where: the grammar question on a phone (`QuestionView`, ADR-021 §5). At 412 × 839, 8 of 214
   items open with no option fully visible and 26 with at least one option below the fold, while the time runs (8 s at
   score 10). The largest page puts even the cue below the fold. Worst cases: 2-grammar-10, 8-grammar-10, 1-grammar-8,
   1-grammar-9.
   What: when a grammar question opens on the phone, the cue and the first options must be on screen. Keep R30's order
   (instruction, cue, options) and give a long instruction its own bounded, scrollable area, as the explanation on the
   Learn card has. Table cells should not break words in the middle. Prove it with an e2e check on `pixel7` that uses a
   synthetic page with a large table.
3. **Should — R5, R6, R7** (requirements header: every R-number is cited by at least one test name). Where: test titles;
   `tests/unit/project/criteria-coverage.test.ts` checks only per-phase lists, so the gap went unseen. What: cite R5, R6
   and R7 in the tests that prove them, and make the traceability test cover R1–R52.
4. **Should — R39 / R42 (wording).** Where: Browse → Reading (`BrowseReadings.tsx`). A locked reading reads "Lesson 4:
   Lesson 4: Kanas: 0, …". What: say the lesson once, and check the whole row text in the test.
5. **Could — R39.** Where: unlocks are recorded only when Home, Browse → Reading or a reading screen loads. If a new pack
   arrives first (a sync right after the Learning session, or an import straight after it) and adds items to those
   lessons, the reading locks again. What: record new unlocks before a new pack replaces the old one, for example when a
   Learning session ends.
6. **Could — R3.** Where: `projectProgress` counts the start of a session as activity. Opening a Quiz and leaving without
   an answer makes the tile say "just now". What: count a session from its first answer or its result.
7. **Could — import message (T-2-01).** "(1 problems found)" → "(1 problem found)"; keep the plural for the others.

## Open points settled
| Point | Decision |
|---|---|
| T-2-04, sentence endings | **Accept.** The rule reads the English gloss; in the real deck no gloss, written form or reading ends with a full-width mark, so `。！？` would change nothing |
| T-2-01, "(1 problems found)" | **Change** (change 7) |
| T-3-06, stricter meaning options | **Accept.** It is the right reading of R33, and it costs nothing: every word and kanji question on the real pack still has 4 options |
| T-2-12, Japanese font on the PC | **Ask the user** (Q-25). This PC has no mincho font, so Japanese shows in a gothic (sans-serif) font. It is readable and correct |
| T-7-06, options below the fold on a phone | **Change** (change 2). R22 and the wording of R30 hold, but a timed question whose options cannot be seen is not fair to the learner. Doubling the time (Q-18) was not meant to pay for scrolling |

Also noted, no change needed:
- 3 grammar cues repeat a wrong option word for word. Options are shown as authored (decisions.md, 2026-12-20).
- On about 10 grammar items the worked example ends in a word or phrase, not a full sentence, because the source's option is
  one. Accepted under R52.4.4.
- Home still says "Hello Flashcardo" (US-1.1.1). Mention it at the demo; a new title needs only the user's word.

## For the final demo (user's devices)
1. Import the rebuilt content pack again (progress is kept).
2. Connect Google Drive on the PC and on the phone, learn on one, quiz on the other (D3). First real Google sign-in.
3. The Phase 1 (demo) criteria: install on Android and on the PC, open offline on both, "Update available" on both
   (US-1.2.1–3, US-1.3.3, US-1.4.8, US-1.5.3).
4. Show the Japanese font on the PC (Q-25). Say that the stats screen and the JSON backup were scoped out by the user's
   decision of 2026-12-20.

## Corrections (main session, 2026-12-21; not re-reviewed by the product owner)
| Change | Result |
|---|---|
| 1. R27 | Fixed: `KanjiItem.alsoRead` from KANJIDIC2, pack schema v4 (ADR-012 §6). Rebuilt real pack (id `46f19a88…`), 20,640 kanji → reading questions against KANJIDIC2: 0 valid readings offered as wrong (187 without the new field), all with 4 options |
| 2. Grammar layout | Fixed: the instruction has its own scroll box (ADR-021 §5). All 214 real items, one cue each: cue and at least 2 options on screen on the phone and the PC; on the phone the last option of 7 items is still below the fold (26 before), on the PC none |
| 3. R5, R6, R7 | Cited; `criteria-coverage.test.ts` now requires every rule R1–R52 in a test title |
| 4. Browse → Reading wording | Fixed: the lesson is said once |
| 5. R39 | Fixed: the end of a Learning session records new unlocks before its sync |
| 6. R3 | Fixed: a session start alone is not activity |
| 7. Import message | Fixed: "1 problem found" |
