# ADR-005 — Versioning, build label and the service-worker update flow

Status: accepted (2026-12-18, Phase 1) · Requirements: D4, US-1.3.1–2, US-1.4.2–7, US-1.5.1–2

## Context
The user wants every pushed version to reach both devices by itself (D4), to see which version runs (US-1.5), and to choose
when a new version takes over, so that a session is never cut by a reload (US-1.4). PLAN §7 prescribes
`registerType: 'prompt'` with an "Update available" banner.

## Decision
### Version and label
- `package.json` `version` follows `0.<phase>.<patch>`. The first ticket of a phase sets `0.<phase>.0` (Phase 1: `0.1.0`).
  The patch number is bumped only for a deliberate user-visible release (e.g. the demo push). It is not bumped per ticket,
  because the label already differs on every push.
- `BuildInfo = { version, builtAt, commit }`, computed in `vite.config.ts` (env overrides `FLASHCARDO_BUILT_AT`,
  `FLASHCARDO_COMMIT`, then `GITHUB_SHA`, then `git rev-parse HEAD`, then `dev`) and injected as `__BUILD_INFO__`.
- Label (pure, `src/domain/version.ts`): `` `v${version} · ${YYYY-MM-DD} ${HH}:${mm} UTC · ${commit7}` ``, e.g.
  `v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1`. Separator: space, U+00B7, space. An unparsable `builtAt` gives
  `unknown date` instead of date and time. The commit id makes labels of two different pushes differ even within the same
  minute (US-1.5.2). Confirmed by the PO: US-1.5.1 now names the 7-character commit id.
- `dist/version.json` = `{ version, builtAt, commit, label }`, never precached.

### Service worker
- vite-plugin-pwa 2.0.0 `generateSW`, `registerType: 'prompt'`, `injectRegister: false`, Workbox `skipWaiting: false`,
  `clientsClaim: false`, `cleanupOutdatedCaches: true`, `navigateFallback: 'index.html'`, precache
  `**/*.{html,js,css,svg,png,webmanifest}`, with `includeManifestIcons: false`. The icons are already matched by the glob, so
  the plugin's default would list them a second time. That duplicate is harmless but noisy (PO note in `R-T-1-06.md`); it is
  removed in T-1-08.
- Registration through `useRegisterSW` (`virtual:pwa-register/react`) in `src/app/update/useUpdatePrompt.ts`, mounted once by
  `src/app/PwaRoot.tsx` in production builds only (`import.meta.env.PROD`). The dev server has no service worker.

### When the app looks for a new version
| Trigger | Mechanism |
|---|---|
| App opened (any navigation) | browser-native update check of `/flashcardo/sw.js` (HTTP cache bypassed by default) |
| Back in the foreground | `visibilitychange` → `visible` → `registration.update()` |
| Network back | `window` `online` event → `registration.update()` |
| Kept open | every 60 minutes → `registration.update()` |
`startUpdateChecks(check, env, { intervalMs })` in `src/app/update/updateChecker.ts` implements the last three. It skips a
check while `isOnline()` is false and while a previous check is still pending, swallows rejections (no unhandled rejection,
no console error), and returns a `stop()` function.

### What the user sees
- A waiting worker → `onNeedRefresh` → banner **"Update available"** with **"Update"** and **"Later"**. The old version keeps
  running.
- "Update" → `updateServiceWorker(true)` (skip-waiting message). The new worker activates, the plugin's `controlling`
  handler calls `window.location.reload()` once, and the new label shows. Both buttons are disabled while updating.
- "Later" → the banner hides for the rest of this page session: returning to the foreground does not show it again for the
  same version (US-1.4.4 as clarified by the PO, `docs/reviews/R-design-phase-1.md`). A later `onNeedRefresh` (an even
  newer version) shows it again. On the next app open, either the waiting worker has activated (new version, no banner) or workbox reports the
  already-waiting worker and the banner shows again.
- No other code path reloads the page or calls `skipWaiting`.

## Alternatives
- **`registerType: 'autoUpdate'`**: reloads by itself and could cut a quiz. Violates US-1.4.5. Rejected.
- **Polling `version.json` instead of the service worker**: duplicates what the browser already does and still needs the
  service worker to switch versions. Rejected (`version.json` is kept for CI and humans only).
- **Showing the banner again on every foreground return after "Later"**: rejected by the PO (no nagging; US-1.4.4 now says
  so explicitly). Phase 4 reviews the banner behaviour during sessions (position, long-lived Android sessions).

## Consequences
- Every later screen is safe from unexpected reloads. A future "update after this session" behaviour (if wanted) can build
  on `useUpdatePrompt`.
- First visit: the worker installs and precaches but does not control the first page. The next open (online or offline) is
  served from the precache.
