# ADR-011 — Progress as an append-only event log with pure projections

Status: accepted (2026-12-20, Phase 3) · Requirements: R2, R3, R4, R13–R16, R18, R43, R44, R48

## Context
Scores, "learned", "known", the last activity of a category and the spacing rule all depend on what happened in past
sessions. Phase 5 syncs progress between the PC and the phone through per-device files merged by union (PLAN §2.4). A
mutable score row per item would conflict between devices; an event log merged by id does not.

## Decision
1. **Events, schema 1** (`src/domain/events.ts`), each with `id` (unique string from the app), `ts` (ms, injected clock)
   and `device`:
   - `sessionStarted { sessionId, category, mode: 'learn' | 'revise' | 'quiz' }`;
   - `answer { sessionId, itemId, outcome: 'correct' | 'wrong' | 'timeout' }` (learning checks, revision and quiz
     answers; the mode comes from the session);
   - `learned { sessionId, itemIds }`, written at the Learning result screen (R48.3).
   Reading and settings events are added by Phases 4–6 as new kinds; existing kinds never change meaning.
2. **Projection** `projectProgress(events)`: drop duplicate ids, sort by `(ts, id)`, replay once.
   - Score: answers of `quiz` sessions only (R13), +1 correct, −2 wrong or time-out (R14, R15), clamped 0..10 (R16),
     starting at 0 (R43). Answers whose session is unknown are ignored (they cannot be placed in a mode or category).
   - Learned: the first `learned` event of the item; later ones change nothing (learning happens once).
   - Last asked: the latest answer `ts` of the item in any mode (R48.2 ties).
   - Sessions: category, mode, start `ts`, and the items with at least one answer, in start order.
   - Last activity (R3): the latest `ts` of any event that belongs to a session of the category, except the session's
     start (amended 2026-12-21, final review change 6: a session that was only opened is not activity).
3. **Spacing** (R18, R44): `recentlyAskedItems(progress, category)` = items asked in the last 4 `revise`/`quiz`
   sessions of the category that asked at least one item. A session left early counts with what it asked; one that
   asked nothing does not count (it "asked no item", so it cannot space anything).
4. Projections are pure and cheap (thousands of events). Phase 4 may cache them; the log stays the truth.

## Consequences
- Sync (Phase 5) is a union of files; replaying gives the same scores on every device.
- Two devices learning the same item offline both write `learned`; the first one wins, and the score is still one
  replay of quiz answers.
- Clock skew between devices only reorders events with near-identical times; the rules tolerate it.
- The §5 sketch (`correct` + `timedOut`, answer `mode`) is replaced by `outcome` and the session's mode.
