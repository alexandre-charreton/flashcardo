# ADR-016 — Sync protocol: per-device monthly event files, newest settings, newest pack in Drive appdata

Status: accepted (2026-12-20, Phase 5) · Requirements: D3, R24, R44, R46 · Builds on ADR-008, ADR-011, ADR-014 ·
Decisions: decisions.md 2026-12-20 "Phase 5 sync"

## Context
Progress is an append-only event log with ids (ADR-011), stored per device (ADR-014). D3 asks for sync through the
user's Google Drive; R24 says the content pack reaches the other devices only through that Drive. The user decided that
the engine settings sync too, the newest save winning. Drive has no append operation: an upload replaces a whole file.
There is no server of ours, and two devices may sync at the same moment.

## Decision
1. **Folder**: Drive's hidden `appDataFolder` (scope `drive.appdata`), so the app cannot read or change the user's other
   files, and the user's Drive view stays clean.
2. **Events**: each device writes only its own files, one per UTC month of the event time:
   `events.<device>.<yyyy-mm>.jsonl`, one JSON event per line in `compareEvents` order, with `appProperties.count`.
   Merge is the union by event id (`appendEvents`, a `put` by id). Two devices never write the same file, so there is
   no write conflict. A month file stops changing when the month ends, so a sync re-uploads only the current month
   (about 450 KB for 3,000 events) instead of the whole history.
3. **What to send and fetch is found by counting**, with no upload log: a device uploads a month when it holds more of
   its own events for that month than the remote file's `count`, and downloads a file when its `count` differs from
   the count it merged last time (`pulled[name]` in the `sync` row). Events are never deleted, so equal counts mean
   equal content. An interrupted run leaves nothing wrong: the next run finds the same differences again. The device's
   own files are read too, so a device that lost a write can get its own events back.
4. **Settings**: `settings.<device>.json` per device, with the `savedAt` of the save. The newest `savedAt` wins. For
   two saves at the same moment, the larger settings text (`JSON.stringify`) wins, which every device can compute: a
   pulled record does not keep its origin device, so a device id cannot break the tie (T-5-04). A device uploads its
   own file only when its record is newer than every remote one, so a pulled record is not sent back. Defaults never
   saved (`savedAt` 0) are never uploaded. Custom settings stored before Phase 5 have no save time: they read as
   `savedAt` 1 (`SAVED_BEFORE_SYNC`), so they reach a new device but lose to any later save (Phase 5 review). The
   theme is not synced.
5. **Pack**: one `content-pack.json` with `appProperties.packId` and `builtAt`. The later `builtAt` wins (then the larger
   `packId`); a device without a pack takes the remote one; a device whose pack is newer uploads it. The pack's JSON is
   kept on the device at import (Dexie `packFile` table, version 3), because the stored items alone cannot rebuild the
   file (its `sources` are not kept). A pack imported before Phase 5 has no stored JSON: that device asks for one more
   import before it can send it.
6. **Validation of everything read**: each event line goes through a zod schema (ids, kinds, categories, modes,
   outcomes, finite `ts`, at most 1,000 learned ids), and its `device` must match the file name. A bad line is skipped
   and counted, and the rest of the file is kept. Settings go through `readSettings`, and the pack goes through
   `parseContentPack` (the import's own check). Size limits: 16 MiB per event file, 1 MiB per settings file, and
   `MAX_PACK_BYTES` for the pack.
7. **Names**: device ids match `^[A-Za-z0-9-]{1,64}$` (the app makes UUIDs), and months match `yyyy-mm`. Files with
   other names in the folder are ignored.
8. **Two files with one name** (added after the Phase 5 review): Drive allows them, and they happen when two tabs of
   one device, or two devices, create a file at the same moment. For each name, the file with the smallest id is the
   canonical one: it is read for the pack and written for every push, the same on every device. Events are pulled from
   every copy (the merge is a union by id). The pull cursor keys another copy by `name#id`, so the copies do not
   overwrite each other's count. Extra copies are not deleted (the port has no delete); they stay small and are read
   once.

## Alternatives
- One growing file per device (PLAN §2.4 sketch): each sync would re-upload the whole history (megabytes on a phone
  after a year). Monthly files keep that sketch's no-conflict property and bound the upload.
- Chunks of a fixed event count: a clock that moves back would shift events between chunks that were thought sealed.
  Months are keyed by the event's own time, so each event always lands in the same file.
- One shared file that all devices merge into: it needs locking or compare-and-swap (Drive's `If-Match` is not reliable
  for media uploads), and two devices syncing together could lose events. Rejected.
- Settings as events: they would merge for free, but events never change meaning once written (ADR-011). A newest-wins
  record is simpler and is what the user asked for.
- Rebuilding the pack from the stored items: the stored meta has no `sources`, so `parseContentPack` would refuse the
  rebuilt file. Storing the JSON costs about 1 MB.

## Consequences
- Drive holds about 12 small files per device per year, plus the pack and one settings file per device.
- Every run lists the folder and downloads only what changed. A first sync on a new device downloads everything.
- The union by id means an event can never be removed by sync. A future "reset progress" would need a new event kind.
