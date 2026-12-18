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
  `clientsClaim: true` (changed 2026-12-18, see "Amendment" below), `cleanupOutdatedCaches: true`, `navigateFallback: 'index.html'`, precache
  `**/*.{html,js,css,svg,png,webmanifest}`, with `includeManifestIcons: false`. The icons are already matched by the glob, so
  the plugin's default would list them a second time. That duplicate is harmless but noisy (PO note in `R-T-1-06.md`); it is
  removed in T-1-08. T-1-08 also sets `globIgnores: ['manifest.webmanifest']`, because the plugin adds the manifest to the
  precache by itself and the glob would list it a second time. Result: **9 precache entries**, each URL exactly once
  (`index.html`, `manifest.webmanifest`, `favicon.svg`, the 3 icons, the CSS, the app JS and workbox-window), checked by
  the e2e test `US-1.1.5: the service worker precaches every app file exactly once` (`R-T-1-08.md`).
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
- No other code path reloads the page or calls `skipWaiting`. The one exception is the Amendment fallback below, which also
  runs only inside the "Update" tap handler.

## Alternatives
- **`registerType: 'autoUpdate'`**: reloads by itself and could cut a quiz. Violates US-1.4.5. Rejected.
- **Polling `version.json` instead of the service worker**: duplicates what the browser already does and still needs the
  service worker to switch versions. Rejected (`version.json` is kept for CI and humans only).
- **Showing the banner again on every foreground return after "Later"**: rejected by the PO (no nagging; US-1.4.4 now says
  so explicitly). Phase 4 reviews the banner behaviour during sessions (position, long-lived Android sessions).

## Consequences
- Every later screen is safe from unexpected reloads. A future "update after this session" behaviour (if wanted) can build
  on `useUpdatePrompt`.
- First visit: the worker installs and precaches, then claims the first page (`clientsClaim: true`), without reloading it.
  The next open (online or offline) is served from the precache.

## Amendment (2026-12-18, after T-1-07): "Update" on a page the service worker does not control
**Problem** (T-1-07 dev report). A page that no worker controls never gets `controllerchange`/`controlling`, so "Update"
activates the new worker but nothing reloads, and both buttons stay disabled until the app is reopened. This happens on
the very first page of a device: with `clientsClaim: false`, that page loaded from the network and is never claimed. It
also happens after a hard reload (Ctrl+Shift+R bypasses the worker for that page). US-1.4.3 fails in those cases.

**Decision.**
1. **`clientsClaim: true`** in the generated worker. When the first worker activates, it takes control of the open
   first page **without reloading it**. The page already runs the same build that worker precached. A later update then
   follows the normal path: waiting → "Update" → skip-waiting → `controlling` (isUpdate) → one reload. The
   vite-plugin-pwa reload listener is attached only after a prompt, so the first claim cannot reload anything.
   `skipWaiting` stays `false`.
2. **Fallback for a page that was not controlled when it loaded** (the first page of a device, or a hard reload): inside
   the "Update" handler only, if `navigator.serviceWorker.controller` was `null` **when the page loaded** (a value read
   once, at load), the app sends the skip-waiting message as usual. It does not test the controller at the moment of the
   tap: workbox-window decides at registration whether a later controller change counts as an update. On a page that was
   uncontrolled at load, the plugin therefore never reloads, even after `clientsClaim` has made the page controlled.
   A tap-time check would then skip the fallback too (confirmed by the T-1-07 addendum tests). Using the load-time value
   gives exactly one reload in every case: the plugin's for pages controlled at load, the fallback's for the others. It then waits until the formerly waiting worker reaches `activated` (at once if
   there is no waiting worker any more) and calls `window.location.reload()` once. This is a direct result of the
   user's tap, so the rule "the app never reloads on its own" (US-1.4.5) still holds. `location.reload` appears in
   `src/` exactly once, in `src/app/update/`, and only on the "Update" path (helper `firstPageUpdate.ts`).

**Alternatives.** Accepting the gap as a documented limitation was rejected: it breaks US-1.4.3 on the first day of
each device, which is exactly the demo scenario. Using the fallback alone (without `clientsClaim`) was also rejected:
the first page would stay uncontrolled for its whole life, and the standard path is the better-tested one.

**Consequences.** No requirement changes. US-1.4.3 now also holds on the first page and after a hard reload. One edge
case remains: a deployment can land between the first page's HTML load and the worker install. The worker then belongs
to the new build while the page shows the old label, and no banner appears. The next app open runs the new version,
which US-1.4.4 allows. Implemented by the T-1-07 addendum.

**Expected behaviour, confirmed in T-1-07: a hard reload with a single app window.** Suppose the user hard-reloads the
only window of the app (Ctrl+Shift+R, PC only, and the app is not in the middle of an update). The old worker then has
no controlled client left. When a newer version is deployed, it installs and **activates at once**, with no waiting phase,
so no "Update available" banner appears. The page keeps showing the old label, and the next app open runs the new version.
The app never changes version on its own (US-1.4.5), and the next open has the new version (as in US-1.4.4). In this one
case, the US-1.4.2 banner does not appear, because the browser skips the waiting phase. This is a deliberate developer
action, not a normal user path, so it is accepted and not fixed. It is reported to the PO. The e2e test for the
hard-reload fallback therefore keeps a **second app window open**, so that the new version has to wait. It also sends
CDP `Network.enable` before `Network.setBypassServiceWorker`, because the bypass has no effect without it.
