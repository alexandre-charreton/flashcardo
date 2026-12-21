# ADR-019 — Reading progress: unlock and attempt events, grading and the reading screens

Status: accepted (2026-12-20, Phase 6) · Requirements: R3, R8, R9, R39, R40, R41, R42, R44, R51, D3

## Context
R39: the readings of lesson N unlock when every kana and every Kanjis and Lessons item of lessons 1…N is learned. Once
unlocked, a reading stays unlocked, even if a later pack adds items. R41: after submit, automatic answers are graded,
and long Japanese and English answers are self-marked. R42: one reading = one item; it is known when its latest finished
attempt is ≥ 80 %; untimed; never changes another category's scores; a reading left before every counted answer is
graded records nothing. Progress is an event log merged by sync (ADR-011, ADR-016).

## Decision
1. **Two events** (ADR-011 log, synced as is; `src/domain/events.ts`, `src/sync/eventSchema.ts`):
   - `readingUnlocked { id, ts, device, readingIds: string[] }`. It is written when the app finds readings that the rule
     unlocks and that no earlier event recorded. A reading is unlocked when the rule holds now, or when any
     `readingUnlocked` or `readingAttempt` event names it. That makes "stays unlocked" hold on every device, after a
     new pack too.
   - `readingAttempt { id, ts, device, readingId, correct, counted }`. It is written once per finished attempt. The given
     answers are not stored: no rule needs them, and they would grow the sync files.
   Neither event carries a `sessionId` or a `sessionStarted`. So readings never enter the spacing rule (R44) or an item
   score (R42), by construction.
2. **Projection** (`src/domain/reading.ts`, pure): `readingStates(readings, items, progress)` gives one state per
   reading: `locked` (with `itemsLeftToUnlock`, R39), `new` (unlocked, no finished attempt), or `done` (the latest
   attempt's percent, rounded down, with `known` = percent ≥ 80). `readingSummary` gives known / total, the last
   activity (the latest `readingAttempt`), the next reading (the first `new` one in Genki order) and the done list.
   `projectProgress` ignores the two kinds for scores and spacing, and tracks the Reading last activity from
   `readingAttempt`.
3. **Grading** (`src/domain/readingGrade.ts`, pure):
   - `gradeAuto(blank, given)` uses `typedAnswerMatches` (R40).
   - A self-marked blank with an empty answer is wrong without asking (R40: an empty answer is wrong). Any other
     self-marked blank waits for the user's "I was right" / "I was wrong".
   - `attemptResult(blanks, given, marks)` gives `{ finished, correct, counted, percent }`. `counted` = auto + self.
     The attempt is finished when every self-marked blank has a mark. `percent` = ⌊100 × correct / counted⌋, and 100
     when `counted` is 0.
4. **Screens** (hash routes, ADR-009):
   - **Home Reading tile** (R42, R51): known / total, a progress bar, the last activity, "New reading" and "Redo".
     "Redo" is disabled when no reading has a finished attempt.
   - `#/reading/next`: opens the next reading. With none, it shows a message: what the next locked reading still needs
     ("Lesson 4: Kanas: 20, Kanjis: 12, Lessons: 40 to learn."), or that every reading is done.
   - `#/reading/redo`: the done readings, each with its latest %, as links.
   - `#/reading/:id`: the reading itself. A locked one shows only what it still needs. Otherwise the screen shows the
     title, the instructions and the body, with a text field at each blank (`lang="ja"`, no autocorrect or
     autocapitalisation, labelled "Answer n"), and a "Check answers" button. After the check, the fields are read-only.
     Each auto answer shows ✓, or ✗ with its accepted answer(s). Each self-marked answer shows the given answer, the
     model answer (the first accepted form) and the buttons "I was right" / "I was wrong". When the attempt is
     finished, the app writes the `readingAttempt` and shows "Result: 85 % (17 of 20)". Leaving earlier writes nothing.
   - **Browse → Reading**: every reading in Genki order, with its state (to learn per category, New, or the latest %).
     An unlocked one links to its screen.
   - The `readingUnlocked` event is written by the hook that loads the reading states (`useReadingData`), the first
     time a load finds new unlocks. Sync then triggers as for a session end. The end of a Learning session records them
     too, before its sync (amended 2026-12-21, final review change 5): a new pack that arrived before the next load could
     otherwise lock a reading again.
5. **Untimed**: the reading screen has no timer bar, and no `TimerBar` code runs there.

## Alternatives
- **Recompute unlocks from the rule only**: a new pack that adds items to a lesson would lock readings the user already
  had. Rejected (R39 "stays unlocked").
- **Keep unlocks in local storage only**: devices would disagree after a pack change. Rejected: an event syncs.
- **Store the given answers in the attempt**: no requirement uses them. Rejected (YAGNI, smaller files).

## Consequences
- Old app versions reject lines of the two new kinds as damaged (`rejectedLines`) until they are updated. The lines stay
  in Drive, so nothing is lost.
- The Reading total is the number of readings in the pack (30 with the fork), not a constant.
