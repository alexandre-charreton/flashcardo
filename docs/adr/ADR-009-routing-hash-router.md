# ADR-009 — Navigation: React Router 8 with a hash router

Status: accepted (2026-12-19, Phase 2) · Requirements: D1, D4; screens of Phases 2–7

## Context
Phase 2 adds the first screens beyond the home page: import, item browser and item detail. Later phases add Learn,
Revise, Quiz, Reading, Settings and Stats. The app is static on GitHub Pages under `/flashcardo/`, with a service worker
whose `navigateFallback` is `index.html`. A path-based URL opened before the service worker is installed would get
GitHub's 404 unless a `404.html` copy trick is added.

## Decision
- **react-router 8.5.5**, data mode: `createHashRouter(routes)` + `<RouterProvider>`. URLs look like
  `/flashcardo/#/browse/kanji`. The server and the service worker only ever see `/flashcardo/`, so nothing changes in
  ADR-004/005 (no `404.html`, no extra precache entries).
- Routes (Phase 2): `/` Home · `/import` Import · `/browse/:category` list (`kana | kanji | lesson | reading`) ·
  `/browse/:category/:itemId` detail. An unknown route renders a "Page not found" message with a link home.
- `src/ui/routes.tsx` exports the route table `appRoutes`. `src/main.tsx` creates the hash router from it, and component
  tests create a `createMemoryRouter(appRoutes, { initialEntries })` from the same table. A layout route `AppShell` (in
  `src/ui/`) renders the screen through `<Outlet/>`, with the version label and the update banner on every screen.
  The version label and the update state reach `AppShell` through a React context, so the router is created once and
  never rebuilt when the update state changes.
- The home page keeps its Phase 1 heading "Hello Flashcardo" and version label until Phase 4 replaces it with the
  category tiles (R51), so every US-1.x test stays valid.

## Alternatives
- **Browser router + `404.html` copy**: nicer URLs, but every deep link served before the service worker gets HTTP 404,
  and it needs build tooling. Rejected for a personal app.
- **A home-grown hash router**: little code, but every later screen would need conventions the library already has.
  Rejected.

## Consequences
- The deep links of the installed app are hash URLs. This is invisible in the standalone window.
- The router adds about 40 KB to the bundle, far within the 3 MiB published-app budget.
