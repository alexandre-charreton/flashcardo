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
- Tests that need another browser context use the `newContext` fixture. It applies the project's device settings and
  attaches the same console-error listeners. ESLint forbids `browser.newContext` / `launchPersistentContext` in spec
  files (follow-up C of `docs/reviews/R-T-1-04.md`, implemented in T-1-06). `tests/e2e/harness.spec.ts` self-tests the
  guard with `test.fail()`.
- Foreground return is simulated by redefining `document.visibilityState` to `hidden`, then to `visible`, and dispatching
  `visibilitychange`. The hourly check is proven by a unit test with fake timers, not in the browser.
- Spike evidence (2026-12-18): with this harness, the banner appeared about 2.5 s after reopening the app on a new deployment;
  "Update" caused exactly one main-frame navigation and showed build B; offline reload and a new page both showed build A
  with zero console errors. Chrome activated the waiting worker on a plain reload after "Later" (a single window), which is
  why US-1.4.4 tests accept "banner or new version".
- **Local worker cap** (added 2026-12-18 after T-1-03, PO review `docs/reviews/R-T-1-03.md`): `playwright.config.ts` sets
  `workers: process.env.CI ? undefined : 2`. Local runs use at most 2 workers. CI keeps Playwright's default.
  - Reason: on the dev PC, loopback HTTP intermittently stalls for about 19 s on 2–12 % of requests. The developer
    reproduced it with plain Node HTTP, outside Chrome (T-1-03 dev report). Antivirus (Avast) web shielding of loopback
    traffic is suspected but not proven. With 1–2 workers, 70/70 tests passed over 5 runs. CI runners are not affected.
  - Revisit when a local e2e run times out again with 2 workers, when the local e2e run time becomes a problem as tests are
    added (about 40 by the end of Phase 1), or when the PC's antivirus setup changes.
  - Fallback: `workers: 1` locally. Agents never change antivirus or other security settings. Excluding loopback traffic
    is the user's own choice.
  - Per-worker warm-up (added 2026-12-20 in T-5-07): the stall shows up mostly on the first page loads of a newly
    launched browser. In 3 failures (T-3-03, T-5-06, T-5-07) it hit the first test of a worker (about 11 s, then a
    `net::ERR_CONNECTION_RESET` that failed the console-error check). The auto, worker-scoped `warmUp` fixture
    (`tests/e2e/fixtures.ts`) loads the app once in a throw-away context before the first test, retries up to 3 times,
    and reports any load over 5 s. Evidence: 3 full runs at 116/116; in one of them, each worker's warm-up took about
    10 s and every test still passed. The stall can still hit a later load (a 10.7 s desktop harness test in the T-5-07
    check, which passed); the resets seen so far all came on the first loads.
- **Committed screenshots** (`tests/e2e/__screenshots__/<ticket>/`, the only PNG location in `tests/` that the guard
  allows, ADR-004) may show only the app's own screens and **synthetic** test data. They must never show Genki, deck or GSR
  text or pictures (R24, US-1.6.3, US-1.6.5). The PO checks every committed screenshot in the ticket review.
- `page.waitForTimeout` is allowed only to show that something does **not** happen (no reload, no banner), at most 3 s,
  with a comment.

### Known local issues (Windows dev PC)
- **Vitest "failed to find the current suite", no tests run** (seen in T-1-02 and T-1-04). **Cause, confirmed in T-1-06**
  (dev report, `docs/tasks/T-1-06.md`; review `docs/reviews/R-T-1-06.md`; reproduced 3/3): the Vitest script path and
  the working directory used **different drive-letter cases**, a lower-case `f:\…\vitest.mjs` with an upper-case `F:\`
  working directory. Vitest then loads its runner twice under two path spellings, and the test file registers with the
  wrong instance. The working-directory spelling alone does not matter: plain `vitest run` failed 0/20 from `f:\` and
  0/20 from `F:\`. The first wrapper (as written in T-1-06 step 7) normalised only the working directory, so it created
  that mismatch and failed 20/20 from `f:\`.
  **Fix (in place since T-1-06):** `tools/run-vitest.ts` computes the canonical working directory (real path, upper-case
  drive letter) and resolves the Vitest script path **against that same canonical directory**. Both spellings then
  agree. Result: 0/20 failures from `f:\` and 0/20 from `F:\`. Rule: `npm run test:unit` (and `npm run check`) must
  start Vitest through this wrapper, never `npx vitest` directly, when the result counts for a gate. CI (Linux, no drive
  letters) is unaffected. Revisit if Vitest normalises Windows drive letters itself; then the wrapper can be removed by ADR.
- **Config-file imports carry explicit `.ts` extensions** (`allowImportingTsExtensions` in `tsconfig.node.json`, which
  is `noEmit`). This keeps the gate output free of Vite's extensionless-import warning, so new warnings stay visible
  (follow-up B, T-1-06 step 8).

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
