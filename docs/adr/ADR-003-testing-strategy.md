# ADR-003 — Testing strategy: Vitest units, Playwright e2e with a switchable static server

Status: accepted (2026-12-18, Phase 1) · Requirements: US-1.7.1, US-1.7.5, US-1.4.x, US-1.3.x, CLAUDE.md test rules

## Context
CLAUDE.md requires `npm run check` = lint + typecheck + unit + e2e, tests named after the rule they prove, fake timers, and
synthetic fixtures only. Phase 1's hardest behaviours involve the service worker: install, offline start, update detection,
"Update" reloads once, "Later" keeps the old version. To prove them automatically, a test must control **which deployment
the server serves** and **whether the network is up**, while a real Chromium runs a real service worker.

## Decision
### Unit tests (Vitest 5.1.2)
- Location `tests/unit/**/*.test.ts(x)`, mirroring the source tree. Default `environment: 'node'`. Component tests add the
  docblock `// @vitest-environment jsdom` on line 1.
- `restoreMocks: true`. Timers are always faked (`vi.useFakeTimers()`). No real waits.
- Coverage: `@vitest/coverage-v8`, `include: ['src/**', 'tools/lib/**']`, excluding `src/main.tsx`, `src/vite-env.d.ts`,
  `src/app/PwaRoot.tsx`, `src/app/update/useUpdatePrompt.ts` (browser-only wiring, covered by e2e). Thresholds for
  `src/domain/**`: 95 % statements, branches, functions and lines (build fails below this). Reporters: `text`, `html`,
  `json-summary`.
- Vitest config lives in `vite.config.ts` (`/// <reference types="vitest/config" />`), so tests see the same `define`
  values and plugins as the app.

### End-to-end tests (Playwright 1.66.1)
- `tests/e2e/*.spec.ts`. Two projects: `pixel7` = `devices['Pixel 7']` (412×839, `isMobile`, touch) and `desktop` =
  `devices['Desktop Chrome']` with `viewport: { width: 1280, height: 800 }`. Every spec runs in both. `fullyParallel: true`,
  `retries: 0`, `forbidOnly` on CI, `timeout: 60_000`, `expect.timeout: 10_000`, `trace: 'retain-on-failure'`, reporters
  `list` + `html` (`open: 'never'`).
- **Two real production builds** are made before the run by `tests/e2e/build-e2e.ts`: `dist-e2e/a` (commit `aaaaaaa`,
  built at `2026-01-01T10:00:00.000Z`) and `dist-e2e/b` (commit `bbbbbbb`, `2026-01-01T11:00:00.000Z`). It writes
  `dist-e2e/builds.json` with each build's expected label. Both builds pass the published-app check (ADR-004).
- **No `webServer`.** A Playwright fixture `app` starts, **per test**, an in-process `node:http` server on `127.0.0.1:0` that
  mimics GitHub Pages: `/flashcardo` → 301 to `/flashcardo/`, `/flashcardo/<path>` → the file from the current build
  (directories → `index.html`), anything else → 404, the same content types as Pages (`.webmanifest` =
  `application/manifest+json`), `cache-control: max-age=600`. Its controls:
  `deploy('a' | 'b')` switches the served build. `setNetwork('down')` destroys all sockets and refuses new requests, and
  together with `context.setOffline(true)` it simulates airplane mode. `requests` logs every served path and status.
  A separate origin per test means a separate service worker, so tests never share state and can run in parallel.
- A fixture `consoleErrors` (auto) collects `console` errors and uncaught page errors from every page of the context and
  **fails the test at teardown** if any occurred. This proves US-1.1.4 on every test, not only on one.
- Foreground return is simulated by redefining `document.visibilityState` to `hidden`, then to `visible`, and dispatching
  `visibilitychange`. The hourly check is proven by a unit test with fake timers, not in the browser.
- Spike evidence (2026-12-18): with this harness, the banner appeared about 2.5 s after reopening the app on a new deployment;
  "Update" caused exactly one main-frame navigation and showed build B; offline reload and a new page both showed build A
  with zero console errors. Chrome activated the waiting worker on a plain reload after "Later" (a single window), which is
  why US-1.4.4 tests accept "banner or new version".
- `page.waitForTimeout` is allowed only to show that something does **not** happen (no reload, no banner), at most 3 s,
  with a comment.

### Naming and traceability
- Every test title starts with the ids it proves, comma-separated, then `: ` (examples: `'US-1.1.2: the window title reads
  Flashcardo'`, `'US-1.6.1, R24: this repository contains no content'`). Phase 3 onwards: R-numbers the same way.
- `tests/unit/project/criteria-coverage.test.ts` (T-1-08) reads `docs/requirements.md`, collects every criterion marked
  `(auto` in the current phase's user stories, scans every test title in `tests/`, and fails if an id is not cited.

### Fixtures
- Only synthetic fixtures, declared in `tests/fixtures/MANIFEST.json` (`{ "fixtures": [{ "file", "generator",
  "description" }] }`). The repository guard (ADR-004) rejects undeclared files. Phase 1 has no fixture files.

## Alternatives
- **`vite preview` as `webServer`** with one fixed build: cannot switch deployments per test. Rejected.
- **Intercepting the service-worker script with `page.route`**: Playwright does not route service-worker network requests
  reliably (the feature is experimental). Rejected.
- **One shared server with a global "current build"**: forces `workers: 1` and creates order-dependent tests. Rejected.
- **CDP installability check**: returned no errors even for a manifest without icons (spike). Rejected as evidence.
- **Faking the clock in the page (`page.clock`) for the hourly check**: risky with workbox-window's internal timers.
  The unit test covers the hourly check instead.

## Consequences
- `npm run test:e2e` costs two production builds (about 1 s each) plus about 40 browser tests. Acceptable.
- The harness is reused by every later phase (content import, sync with a fake Drive, etc.).
- Locally the developer runs `npx playwright install chromium` once. CI runs
  `npx playwright install --with-deps --only-shell chromium`.
