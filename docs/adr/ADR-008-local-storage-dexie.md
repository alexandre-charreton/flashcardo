# ADR-008 — Local storage: Dexie (IndexedDB) behind a repository interface

Status: accepted (2026-12-19, Phase 2) · Requirements: R24, D1, D3 (later)

## Context
The imported pack (about 2 MB, about 2,650 items) must survive reloads and work offline on both devices. Phase 3 adds the
event log and projections, and Phase 5 adds sync. The UI must stay testable without a browser database.

## Decision
- **Dexie 4.4.7** over IndexedDB. Database name `flashcardo`. **Version 1** stores:
  - `meta`: key path `key`; row `{ key: 'pack', packId, schemaVersion, builtAt, importedAt, sources, counts }`;
  - `items`: key path `id`; indexes `category`, `[category+order]`, `[category+lesson]`; rows = the pack's `kanji` and
    `lessons` items as they are (kana stay in code).
  Phase 3 adds tables (events, projections) in `version(2)` without touching these.
- **Import = replace, atomically**: one `rw` transaction over `meta` + `items` does `items.clear()`, `bulkPut` of every
  item and `meta.put`. A failure rolls back, so the previous pack stays. Progress (Phase 3 on) is keyed by item id and
  never touched by an import.
- **Repository interface** `ContentRepository` (`src/data/contentRepository.ts`). The UI only sees this interface,
  through a React context. Implementations: `createDexieRepository(db, now)` (app) and an in-memory one
  (`tests/support/memory-repository.ts`) for component tests. `now` is injected (no hidden clock).
- Tests of the Dexie implementation use **fake-indexeddb 6.2.9** (`import 'fake-indexeddb/auto'` in those test files only).
- The DB is opened once, by `openAppRepository()` in `src/app/repository.ts`. `navigator.storage.persist()` is requested after each
  successful import (best effort, result ignored), so the browser is less likely to evict the pack.

## Alternatives
- **localStorage**: about 5 MB limit and synchronous. Rejected.
- **Raw IndexedDB**: verbose and error-prone. Dexie is the PLAN baseline. Rejected.
- **Keeping the pack only in memory and re-importing on each start**: not usable offline on the phone. Rejected.

## Consequences
- The pack is stored once per device. Phase 5 adds the Drive transfer of the pack (PLAN §2.4).
- `dexie-react-hooks` is not used. The UI reads through the repository with small hooks and re-reads after an import.
