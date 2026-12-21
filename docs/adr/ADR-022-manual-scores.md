# ADR-022 — Scores set by hand: a `scoreSet` event, and re-reading synced files after an update

Status: accepted (2026-12-21, Phase 8) · Requirements: R53, R13, R39, R43, D3 · Builds on ADR-011, ADR-016, ADR-019

## Context
The user wants to change the scores of items by hand (decisions.md 2026-12-21 "Scores page"), including items never
learned in the app, one at a time or many at once. Progress is an append-only event log merged by sync (ADR-011); there is
no score row to edit.

## Decision
1. **Event** `scoreSet { id, ts, device, itemIds, score }`, without a session. `score` is a whole number 0..10, or `null`
   for "not learned". One event names at most 1,000 items; a larger change is several events stored in one transaction.
2. **Projection**: a number replaces the score, and an item not learned becomes learned at that moment. `null` puts the item
   back to not learned with score 0. Later quiz answers and Learning sessions go on from there, in replay order. The event
   is no activity (R3: no learning or review was done) and no session (R44: it spaces nothing). Its time is this device's
   clock, or 1 ms after the newest event that names one of its items when that is later (a device whose clock is ahead):
   the user's choice must not be undone by something older that only looks newer.
3. **Readings** (R39): after a change the app records the readings it unlocks, as at the end of a Learning session. A
   reading that was unlocked stays unlocked when items are put back to not learned: open readings are recorded before the
   reset, and a reset is refused when that fails.
4. **Sync**: the event schema gains the kind. An app older than this version rejects such lines, and it notes the file as
   read (`pulled[name] = count`, ADR-016 §3), so after its update it would never read them. The pull cursor's key therefore
   starts with the version of the event kinds (`EVENT_KINDS`, now `k2`): an updated app reads every event file once more,
   and the merge by id makes that harmless. **Every new event kind must raise it.**
5. **Screen** `#/scores/:category` (Kanas, Kanjis, Lessons), opened from Settings: it is a rare maintenance task, so it
   takes no place in the main navigation. A list with a lesson filter and a search, a checkbox per item, "Select all", and
   a bar that sets the chosen score. Changing the filter or the search clears the selection, so nothing out of sight is
   ever changed. A change of more than one item asks for a confirmation that says how many items it changes.

## Alternatives
- Writing invented quiz answers to reach a score: it would fake sessions, activity and spacing, and could not lower the
  score exactly. Rejected.
- Editing or deleting old events: the log is append-only, and a union merge would bring deleted events back. Rejected.
- A file format version in Drive that old apps refuse: the old phone app would stop syncing altogether. Rejected.

## Consequences
- Until a device is updated, it shows the scores without the manual changes. After its update and one sync, they agree.
- There is no undo button; a wrong change is corrected by setting the score again.
