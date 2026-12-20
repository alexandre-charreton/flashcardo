# ADR-014 — Study storage (events, device, settings, theme) and injected study services

Status: accepted (2026-12-20, Phase 4) · Requirements: R3, R13–R15, R43, R44, R46, R47, R48 · Builds on ADR-008, ADR-011, ADR-013

## Context
Phase 3 defined progress as an event log with pure projections, and engine settings with defaults and limits. Phase 4
must store both on the device, write the events while a session runs (a session left early keeps its answers, R44),
and give the screens a clock, randomness and ids without letting `src/ui` read the system clock or `Math.random`
(CLAUDE.md). Phase 5 will sync the events; whether settings sync is not decided yet.

## Decision
1. **Dexie `version(2)`** adds `events: 'id, ts'` and `local: 'key'`; `meta` and `items` are unchanged, so an existing
   pack survives the upgrade. `events` holds ADR-011 events as they are. `local` holds `{ key: 'device', value }` and
   `{ key: 'settings', value }`.
2. **`ProgressRepository`** (`src/data/progressRepository.ts`, interface only; the UI never imports Dexie):
   `listEvents`, `appendEvent` (a `put` by id: a repeated event changes nothing), `deviceId` (made once with the
   injected `newId`), `getSettings` (defaults when none or invalid), `saveSettings` (rejects invalid settings).
   Implementations: `createDexieProgressRepository(db, newId)` and `tests/support/memory-progress.ts`, both run by one
   contract test.
3. **Each event is stored when it happens**: `sessionStarted` when the session's first card or question shows, each
   `answer` when given, `learned` when the Learning result screen shows (R48.3). The screen keeps its own copy of the
   events and re-projects it, so it never waits on a full reload of the log. The session recorder hands each event to
   that copy as soon as it is made, before its write settles, so "Again" and "Learn more" plan from it at once (Phase 4
   review). Its writes go one after the other, and an `answer` or `learned` event is written only after its
   `sessionStarted`: `projectProgress` skips events of an unknown session. A failed start write is tried again before
   the next write (the `put` by id makes that safe). Any failed write shows "Your progress could not be saved".
4. **Theme** in `localStorage['flashcardo.theme']` (`system` | `light` | `dark`, default `system`), read before the first
   render. It is a per-device display preference, small and synchronous; IndexedDB would make the first paint flash.
5. **Services**: `AppServices` gains `progress`, `clock` (`Clock`), `rng` (`Rng`), `newId` and `theme` (`ThemeStore`).
   The app passes `systemClock`, `cryptoRng()` (32-bit values from `crypto.getRandomValues` / 2³²), `crypto.randomUUID`
   and `localThemeStore(window)`. Tests pass deterministic ones. ESLint forbids `Date.now`, `new Date()` without
   arguments, `Math.random`, `localStorage` and `dexie` imports under `src/ui`.
6. **Whole-category reads**: `ContentRepository.listAllItems(category)` and `listItemIds(category)` (Genki order). A
   session needs every item of its category for distractors (ADR-012); Home needs only the ids.

## Alternatives
- Mutable score rows: rejected by ADR-011 (sync conflicts).
- Settings as events in the log: would sync them for free, but Phase 5 has not decided that settings sync, and events
  never change meaning once written (ADR-011). A row in `local` can move to sync later without a log change.
- Theme in IndexedDB: async read, so a dark-mode user sees a light flash at start. Rejected.

## Consequences
- The event log on a device grows by about 2 events per question; thousands of events project in milliseconds (ADR-011).
- Phase 5 adds the Drive files from the same `events` table; settings sync is its decision.
