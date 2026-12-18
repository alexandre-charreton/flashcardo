# Flashcardo — Architecture

Version: Phase 1 design (2026-12-18). Owner: architect. Baseline: `PLAN.md` §2. Requirements: `docs/requirements.md` v1.0.
Decisions are recorded as ADRs in `docs/adr/`. This file describes the system as it is designed **now**: Phase 1 in detail,
later phases as a sketch that each phase's design will refine (with new ADRs where a choice is significant).

## 1. System overview

Flashcardo is a **static PWA**. There is no server of ours: GitHub Pages serves the code, the service worker keeps it on the
device, IndexedDB stores the user's content pack and progress, and Google Drive (`drive.appdata`) carries progress between
devices (Phase 5).

```
 PC (dev)                                   GitHub                                Devices (Chrome Android, Chrome/Edge Windows)
 ─────────                                  ──────                                ───────────────────────────────────────────
 content-src/ (git-ignored) ─┐              repo `flashcardo` (public, code only)   https://<user>.github.io/flashcardo/
 tools/ (Node CLIs) ─────────┼─ content ──▶ (never in git)                          ├─ service worker (precache of the app)
                             │  pack                                                ├─ IndexedDB (pack, events, projections)
 src/ tests/ docs/ ── git push ──▶ Actions: guard → lint → types → unit → e2e       └─ Google Drive appdata (Phase 5)
                                           → build → dist check → Pages deploy
```

## 2. Module layout (PLAN §2.2)

```
flashcardo/
├─ src/
│  ├─ domain/      PURE TypeScript. No DOM, no storage, no Date.now()/Math.random()/new Date(). Clock and Rng injected.
│  │               Phase 1: version.ts (BuildInfo, formatVersionLabel). Later: scoring, pools, spacing, timer,
│  │               question formats, distractors, answer normalization, unlock rule.
│  ├─ content/     content-pack zod schema, loader, kana table (Phase 2)
│  ├─ data/        Dexie DB, event store, projections (Phase 2–3)
│  ├─ sync/        SyncPort + GoogleDriveAdapter + FakeAdapter (Phase 5)
│  ├─ ui/          React components and screens. Phase 1: App (home), UpdateBanner, global.css
│  ├─ app/         composition root and browser adapters. Phase 1: buildInfo.ts, PwaRoot.tsx,
│  │               update/updateChecker.ts, update/useUpdatePrompt.ts
│  ├─ main.tsx     entry: mounts <App/> (dev) or <PwaRoot/> (production build)
│  └─ vite-env.d.ts ambient types (vite/client, vite-plugin-pwa/react, __BUILD_INFO__)
├─ tools/          Node CLIs, run with tsx. Existing: inspect-apkg.ts, inspect-gsr.ts, lib/{apkg-reader,gsr,text}.ts.
│                  Phase 1 adds: check-content-guard.ts, check-dist.ts, gen-icons.ts, wait-for-deploy.ts,
│                  lib/guard.ts, lib/dist-check.ts, icons/*.svg (icon sources)
├─ public/         static files copied to the build: favicon.svg, icons/*.png
├─ tests/
│  ├─ unit/        Vitest. Mirrors the source tree: unit/domain, unit/app, unit/ui, unit/tools, unit/project
│  ├─ e2e/         Playwright specs + harness (server.ts, fixtures.ts, helpers.ts, build-e2e.ts)
│  └─ fixtures/    synthetic fixtures only; every file declared in tests/fixtures/MANIFEST.json
├─ .github/workflows/ci.yml
├─ content-src/    GIT-IGNORED (deck, GSR clone, overrides)
└─ docs/           requirements, decisions, architecture, ADRs, tasks, reviews, discovery
```

**Dependency rule.** `domain` imports nothing from the other layers (enforced by ESLint `no-restricted-imports` and by a
separate `tsconfig.domain.json` that has no DOM library). `ui` may import `domain`; `app` may import everything; `tools`
may import `src/domain` and `src/content` (pure code) but never `ui`/`app`.

## 3. Toolchain (ADR-001, ADR-002, ADR-003)

Exact versions (pinned with `--save-exact`; `package-lock.json` committed):

| Purpose | Package | Version |
|---|---|---|
| Runtime | Node.js | 26.x (`.nvmrc` = `26`; dev PC 26.7) · npm 11.19 |
| Language | typescript | **6.0.3** (not 7.x — see ADR-001) |
| Build | vite | 8.4.4 |
| React plugin | @vitejs/plugin-react | 6.3.1 |
| PWA | vite-plugin-pwa · workbox-window | 2.0.0 · 7.4.1 |
| UI | react · react-dom · @types/react · @types/react-dom | 19.3.1 · 19.3.1 · 19.3.4 · 19.3.0 |
| Unit tests | vitest · @vitest/coverage-v8 · jsdom | 5.1.2 · 5.1.2 · 31.3.0 |
| Component tests | @testing-library/react · @testing-library/dom | 16.3.3 · 10.4.2 |
| E2E | @playwright/test (Chromium 161 / headless shell) | 1.66.1 |
| Lint | eslint · @eslint/js · typescript-eslint · eslint-plugin-react-hooks · globals | 10.17.0 · 10.0.1 · 8.76.0 · 7.1.1 · 17.15.0 |
| Format | prettier | 3.10.3 |
| YAML (workflow test) | yaml | 2.9.1 |
| Tools (existing) | tsx · sql.js · fflate · fzstd · kuromoji · @types/node | 4.23.16 · installed versions, pinned exactly |

Later phases (provisional, confirmed by that phase's ADR): dexie 4.4.7, zod 4.6.7, react-router 8.5.5, wanakana 5.3.1.

**TypeScript projects** (`tsc -b` over a solution-style root `tsconfig.json`, no `composite`, all `noEmit`):

| Project | Includes | Libs / types | Module resolution |
|---|---|---|---|
| `tsconfig.app.json` | `src` | ES2023, DOM, DOM.Iterable · `vite/client` | bundler, `jsx: react-jsx` |
| `tsconfig.domain.json` | `src/domain` | **ES2023 only, `types: []`** (DOM use fails to compile) | bundler |
| `tsconfig.test.json` | `tests/unit`, `src/vite-env.d.ts` | ES2023, DOM · `node`, `vite/client` | bundler, `jsx: react-jsx` |
| `tsconfig.node.json` | `vite.config.ts`, `playwright.config.ts`, `tests/e2e` | ES2023, DOM · `node` | bundler |
| `tsconfig.tools.json` (existing, extended) | `tools/**/*.ts` | ES2023 · `node` | NodeNext |

All share: `strict`, `noUncheckedIndexedAccess`, `skipLibCheck`, `noEmit`, `tsBuildInfoFile` under `node_modules/.tmp/`.
App/domain also use `verbatimModuleSyntax` and `erasableSyntaxOnly`. **The existing `tools/` code joins the gate**: it is
type-checked by `tsc -b` (through `tsconfig.tools.json`), linted with type information by ESLint (`projectService`), and
formatted by Prettier. The spike showed 0 type errors and 7 lint errors in it under TS 6.0.3 (fixed in T-1-01 without behaviour
change; both discovery reports must regenerate byte-identical).

**npm scripts** (final shape at the end of Phase 1):

| Script | Command |
|---|---|
| `dev` | `vite` (http://localhost:5173/flashcardo/, no service worker) |
| `build` | `vite build && tsx tools/check-dist.ts dist` |
| `preview` | `vite preview` |
| `guard` | `tsx tools/check-content-guard.ts` |
| `lint` | `eslint . --max-warnings=0 && prettier --check .` |
| `format` | `prettier --write .` |
| `typecheck` | `tsc -b` |
| `test:unit` | `vitest run --coverage` |
| `build:e2e` | `tsx tests/e2e/build-e2e.ts` |
| `test:e2e` | `npm run build:e2e && playwright test` |
| `check` | `npm run guard && npm run lint && npm run typecheck && npm run test:unit && npm run test:e2e` |
| `icons` | `tsx tools/gen-icons.ts` |
| `inspect-apkg`, `inspect-gsr` | unchanged |

## 4. Phase 1 slice in detail

### 4.1 Build and base path
- `vite.config.ts`: `base: '/flashcardo/'`. Every emitted URL (HTML, JS, CSS, manifest, icons, `sw.js`) is under
  `/flashcardo/`. Dev server and `vite preview` also serve under `/flashcardo/`.
- `index.html`: `<html lang="en">`, `<title>Flashcardo</title>`, `<meta name="viewport" content="width=device-width,
  initial-scale=1">` (zoom not disabled), `<meta name="theme-color" content="#3949ab">`, `<link rel="icon"
  href="/favicon.svg" type="image/svg+xml">` (Vite rewrites it to `/flashcardo/favicon.svg`; this also stops browsers from
  requesting `/favicon.ico` at the site root).
- No sourcemaps in production (`build.sourcemap: false`).

### 4.2 Build info and version label (ADR-005)
- `vite.config.ts` computes a `BuildInfo` once per build and injects it with `define: { __BUILD_INFO__: JSON.stringify(info) }`:
  - `version`: `package.json` `version` (Phase 1: `0.1.0`);
  - `builtAt`: env `FLASHCARDO_BUILT_AT` if set, else the build time, ISO 8601 UTC (`2026-12-18T16:20:31.123Z`);
  - `commit`: first 7 characters of env `FLASHCARDO_COMMIT`, else `GITHUB_SHA`, else `git rev-parse HEAD`, else `dev`.
- `src/domain/version.ts`: `formatVersionLabel(info)` → `v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1`.
- A small Vite plugin emits `dist/version.json` = `{ version, builtAt, commit, label }`. It is **not precached** (it is not
  matched by the precache globs), so it always reflects what the server deploys. Used by the CI smoke check and by humans.

### 4.3 Home page (Phase 1)
- `<main>` with `<h1>Hello Flashcardo</h1>` and `<p data-testid="version-label">…label…</p>`. Nothing else (requirements §17:
  no tiles, no settings).
- `<UpdateBanner>` (fixed at the bottom, `role="status"`, text "Update available", buttons "Update" and "Later") when an
  update is waiting and not dismissed.
- Styling: CSS Modules + CSS custom properties (ADR-002). Mobile-first; nothing wider than the viewport; system font stack.

### 4.4 PWA: manifest, icons, offline (ADR-005)
- `vite-plugin-pwa` 2.0.0, `strategies: 'generateSW'`, `registerType: 'prompt'`, `injectRegister: false` (we register through
  `virtual:pwa-register/react`), `devOptions.enabled: false`.
- Manifest (`/flashcardo/manifest.webmanifest`): `id` `/flashcardo/`, `name`/`short_name` `Flashcardo`, `start_url` and
  `scope` `/flashcardo/`, `display: standalone`, `lang: en`, `background_color #ffffff`, `theme_color #3949ab`, icons
  `icons/icon-192.png` (192×192, any), `icons/icon-512.png` (512×512, any), `icons/icon-maskable-512.png` (512×512, maskable).
- Icons: original geometric design (two tilted cards and a dot on an indigo square), authored as SVG in `tools/icons/`, rendered
  to PNG by `npm run icons` (Playwright Chromium screenshot), PNGs committed in `public/icons/`. The maskable variant keeps all
  shapes inside the central 80 % safe zone.
- Workbox: precache `**/*.{html,js,css,svg,png,webmanifest}`, `navigateFallback: 'index.html'`, `cleanupOutdatedCaches: true`,
  `skipWaiting: false`, `clientsClaim: true` (the first page is claimed without a reload; ADR-005 amendment). After the first online visit the app opens offline from the
  precache (first visit installs and activates the worker; the next navigation is controlled).

### 4.5 Update flow (ADR-005)

```
 new push deployed ──▶ browser fetches /flashcardo/sw.js (bypasses HTTP cache: updateViaCache 'imports')
                       triggers: (a) every navigation = app open      (browser, native)
                                 (b) document becomes visible          (updateChecker)
                                 (c) 'online' event                    (updateChecker)
                                 (d) every 60 min while open           (updateChecker)
 sw.js bytes differ ─▶ new worker installs, precaches, then WAITS (no skipWaiting)
                    ─▶ workbox-window 'waiting' ─▶ onNeedRefresh ─▶ banner "Update available" [Update] [Later]
 [Update] ─▶ messageSkipWaiting ─▶ new worker activates ─▶ 'controlling' (isUpdate) ─▶ one window.location.reload()
 [Later]  ─▶ banner hidden for this page session (no re-show on foreground return, US-1.4.4); it shows again on a newer
             'waiting' event (an even newer version)
             next app open: Chrome usually activates the waiting worker at once (new version runs, no banner); if another
             window of the app is still open, workbox reports the already-waiting worker and the banner shows again.
 offline  ─▶ updateChecker skips checks while navigator.onLine is false; failed checks are swallowed (no console error).
```
- `src/app/update/updateChecker.ts`: `startUpdateChecks(check, env, options)` — pure orchestration over an injected
  `UpdateCheckEnv` (scheduler, visibility, online events, online state); unit-tested with fake timers.
- `src/app/update/useUpdatePrompt.ts`: the only file that imports `virtual:pwa-register/react`; returns
  `{ visible, updating, update(), later() }`. Covered by e2e (excluded from unit coverage).
- The app **never reloads by itself**: the only `reload()` is the plugin's `controlling` handler, which is wired only after a
  prompt and fires only after "Update" sends skip-waiting.

### 4.6 Quality gate and CI/CD (ADR-003, ADR-004)
- `npm run check` (PC and CI): content guard → ESLint + Prettier → `tsc -b` → Vitest with coverage → Playwright (two
  builds A/B, projects `pixel7` and `desktop`). Fail-fast (`&&`).
- `.github/workflows/ci.yml`, on **push to any branch** (and manual dispatch):
  - job `check` (ubuntu-24.04): checkout (full history), setup-node from `.nvmrc` with npm cache, `npm ci`, `npm run guard`
    (fails fast before the browser download), `npx playwright install --with-deps --only-shell chromium`, `npm run check`,
    `npm run build` (with the commit SHA), upload the Pages artifact (main only), upload the Playwright report on failure.
  - job `deploy` (`needs: check`, only for pushes to `main`): `actions/deploy-pages`, then `tools/wait-for-deploy.ts` polls
    `<page_url>version.json` until it shows the pushed commit, logs the delay since the push and fails after 15 minutes.
- A failing `check` means no artifact and no deploy: the site keeps the previous version, and devices see no banner.

### 4.7 Content guard (ADR-004; R24, US-1.6)
- **Repository guard** (`tools/check-content-guard.ts`, logic in `tools/lib/guard.ts`): checks every path in the git index
  (`git ls-files`) **and every path ever committed on HEAD's history** (`git log --root --no-renames --name-only -m`, with
  explicit options so the user's git config cannot hide paths). Forbidden: anything under
  `content-src/`; any `content-pack*.json`; Anki files (`.apkg .colpkg .anki2 .anki21 .anki21b`); deck-like media
  (`.mp3 .ogg .wav .m4a .webm .webp .jpg .jpeg .gif`; `.png` outside `public/` and `tests/e2e/__screenshots__/`); any file in
  `tests/fixtures/` not declared in `tests/fixtures/MANIFEST.json` with an existing generator. Case-insensitive.
- **Published-app check** (`tools/check-dist.ts`, logic in `tools/lib/dist-check.ts`), run by `npm run build` and on both e2e
  builds: allowed file types only (`.html .js .css .webmanifest .png .svg`, and `.json` only for `version.json`), no
  forbidden path, file ≤ 1 MiB, total ≤ 3 MiB, at most 50 CJK ideographs and 1,500 kana in all text files together (a
  copied word list or passage would exceed this by far; Phase 1 build has 0 of each). Budgets change only by ADR.

### 4.8 Test strategy (ADR-003)
- Unit (Vitest): `tests/unit/**`, `environment: 'node'`; component tests opt into jsdom with a
  `// @vitest-environment jsdom` docblock. Coverage (v8) over `src/**` and `tools/lib/**`; threshold **95 %** (statements,
  branches, functions, lines) for `src/domain/**`.
- E2E (Playwright): no `webServer`. Each test starts its **own** in-process static server (`tests/e2e/server.ts`, port 0,
  127.0.0.1) that mimics GitHub Pages under `/flashcardo/` and can switch between two prebuilt deployments `dist-e2e/a` and
  `dist-e2e/b` (`deploy('b')`) or drop the network (`setNetwork('down')` + `context.setOffline(true)`). Tests are fully
  isolated (own origin = own service worker) and run in parallel. Projects: `pixel7` (Playwright "Pixel 7": 412×839, mobile,
  touch) and `desktop` ("Desktop Chrome" at 1280×800).
- Every test title starts with the criterion or rule ids it proves, e.g. `'US-1.4.3: tapping Update shows the new version'`
  or `'US-1.6.1, R24: …'` (comma-separated ids, then `: `). A unit test (T-1-08) checks that every (auto) criterion of the
  phase is cited by at least one test title.
- Local Playwright runs use at most 2 workers (CI: default). The reason, when to revisit it and the fallback are in ADR-003.
  Committed screenshots show only app screens and synthetic data (ADR-003).
- Real waits: none in unit tests (fake timers). In e2e, `page.waitForTimeout` is allowed only to assert that something does
  **not** happen, at most 3 s, with a comment.

## 5. Data model (sketch for Phases 2–7; PLAN §2.3 adjusted to requirements v1.0)

```ts
type Category = 'kana' | 'kanji' | 'lesson' | 'reading';
type Subtype = 'hiragana' | 'katakana' | 'kanji' | 'vocab' | 'expression' | 'grammar';   // extended katakana = 'katakana' + flag

interface Item {                       // from the content pack, read-only
  id: string;                          // stable, e.g. "kana:hira:ka", "kanji:<char>", "lesson:L3:<deck-note-guid>"
  category: 'kana' | 'kanji' | 'lesson';
  subtype: Subtype;
  lesson: number | null;               // kana: null (R25)
  order: number;                       // Genki order within the category
  jp: string; reading?: string; romaji?: string;
  meanings: string[];                  // English only (D5)
  readingsOn?: string[]; readingsKun?: string[];   // kanji, hiragana (R27)
  kanjiParts?: string[];               // kanji of the written form, for R36/R37
  // grammar (R30, R52): instruction, cues[{prompt, options[4], correctIndex}], pointName, explanationRef
}

// Progress = append-only event log (sync by union of ids). Score and every statistic are projections.
type Event =
  | { kind: 'sessionStarted'; id; ts; device; sessionId; category: Category; mode: 'learn' | 'revise' | 'quiz' | 'read' }
  | { kind: 'answer'; id; ts; device; sessionId; itemId; mode: 'learn-check' | 'revise' | 'quiz'; correct: boolean; timedOut: boolean }
  | { kind: 'learned'; id; ts; device; sessionId; itemIds: string[] }                 // at the Learning result screen (R48.3)
  | { kind: 'readingUnlocked'; id; ts; device; readingId }                            // R39 "stays unlocked"
  | { kind: 'readingAttempt'; id; ts; device; readingId; correct; counted; answers: {blank; given; verdict}[] }  // finished only (R42)
  | { kind: 'settingChanged'; id; ts; device; key; value };                           // sync scope: decided in Phase 4/5
```
- Score (R13–R16, R43): replay `answer` events with `mode: 'quiz'` in `(ts, id)` order from 0, +1/−2, clamped 0..10.
- Spacing (R18, R44): the last 4 sessions of the category whose mode is revise/quiz **and** that have at least one `answer`.
- Last activity (R3, R51): latest `ts` of any event of a session of that category.
- Projections are cached in IndexedDB and rebuilt from the log on import/sync.

## 6. Content pack (sketch, Phase 2)
One JSON file `content-pack.json`, validated by a zod schema on import:
`{ schema: 1, builtAt, sources: { deckSha256, gsrCommit, gsrEnCommit }, items: Item[], readings: Reading[],
grammarExplanations: {id, html}[], pictures: {id, mime, base64}[], buildReport: {...counts} }`. Built on the PC by
`tools/build-content-pack.ts` from `content-src/` only; never committed (git-ignored, guarded). Imported in the app from a
file picker, stored in IndexedDB, uploaded to Drive appdata (Phase 5).

## 7. Sync protocol (sketch, Phase 5; PLAN §2.4)
- Google Identity Services token client, scope `drive.appdata`, client id from `VITE_GOOGLE_CLIENT_ID`.
- Each device appends only to its own `events-<deviceId>.jsonl` in the appdata folder; it reads all `events-*.jsonl` files;
  merge = union by event `id`; projections recomputed. No write conflicts by construction.
- `content-pack.json` uploaded once from the PC; other devices download it when the local pack is missing or older.
- Triggers: app start, end of each session, "Sync now". Failures queue; the app never blocks on sync.
- OAuth origins: `http://localhost:5173` and `https://<user>.github.io` (the path `/flashcardo/` does not matter for origins).

## 8. Later phases (sketch)
| Phase | Design focus |
|---|---|
| 2 Content | `tools/build-content-pack.ts` (reuses `tools/lib/apkg-reader.ts`, `gsr.ts`), zod schema in `src/content`, kana table, Dexie schema v1, importer + item browser. Raise dist kana budget by ADR if the kana table needs it. Router choice (browser router + `404.html` copy vs hash router) by ADR. |
| 3 Engine | `src/domain`: scoring, pools, spacing, weighted selection, timer formula, formats, distractors (R33, R50), normalization (R40); ≥ 95 % coverage; property tests with seeded Rng. |
| 4 Core UI | Home tiles, Learn/Revise/Quiz, TimerBar (`requestAnimationFrame`, injected clock), Settings, dark mode (`prefers-color-scheme` + `data-theme`). |
| 5 Sync | Drive adapter behind `SyncPort`, FakeAdapter for tests, sync status UI. |
| 6 Reading | GSR extractor, unlock rule R39, typed answers R40/R41, self-marking. |
| 7 Grammar & polish | Grammar items R30/R52, stats, JSON backup, performance, accessibility. |

## 9. Design review notes for the PO (Phase 1)

Nothing in Phase 1 is infeasible. These points are ambiguous or depend on things outside the app. Each one says how the
design reads it. Please confirm or correct.

> **Resolved (2026-12-18):** the PO decided notes 1–15 in `docs/reviews/R-design-phase-1.md` ("Decisions on the
> architect's notes") and clarified §17 (US-1.4.4, US-1.5.1, US-1.7.2, US-1.7.3 now (auto), US-1.7.6 demo release). The
> notes below are kept unchanged as a record. The design and tickets follow those decisions.

1. **US-1.4.1 "within 15 minutes of the push"** depends on GitHub (Actions queue, runner speed, Pages CDN). The pipeline
   normally takes 3–6 minutes, but GitHub gives no guarantee. The design measures every deployment: the `deploy` job polls
   `version.json` and logs "served N s after the push", and it **fails** (red mark on the repo page) when the new version is
   not served after 15 minutes. That shows a breach but cannot prevent it.
2. **US-1.4.2 "within 1 minute"** holds once the device asks the server (on open, when the app returns to the foreground,
   when the network comes back, every 60 minutes while open). The spike shows the banner about 2.5 s after opening. While
   the app sits in the background, browsers slow its timers down, so the check runs when the app comes back to the
   foreground. "Keep it open for one hour" is proven by a unit test with a fake clock, not by a one-hour browser test.
3. **US-1.4.4 "Later"**: in Chrome, opening the app again after "Later" usually starts the new version at once, with no
   banner, if no other window of the app is still open. The criterion allows this ("or the new version is already running").
   Within the same session, the banner does not come back after "Later" when the app returns to the foreground. It comes
   back only if an even newer version arrives. Please confirm this is what you want.
4. **US-1.5.1 label format**: the design adds the 7-character commit id, e.g. `v0.1.0 · 2026-12-18 16:20 UTC · 3f2a9c1`.
   Without it, two pushes built in the same minute would show the same label, which breaks US-1.5.2. This fits the "e.g."
   in the criterion, but it is a visible change.
5. **US-1.2.4**: no automated test can trigger "Install app". The tests check what browsers require (manifest fields, PNG
   icons at their declared pixel sizes, a maskable icon, a service worker that controls the page). Chrome's own installability
   check (CDP `Page.getInstallabilityErrors`) reported no errors in the spike even for a manifest with no icons, so it proves
   nothing and is not used. The real install is checked at the demo (US-1.2.1–3).
6. **US-1.2.5 "original design"**: a test can check only that each icon is rendered from a geometric SVG with no embedded
   image, text, font or external reference. Whether the design really is original has to be checked by eye in the PO review.
7. **US-1.6.3** is checked automatically by a heuristic: allowed file types, size limits, and a budget of Japanese
   characters (≤ 50 kanji, ≤ 1,500 kana in the whole published app). A leaked word list, passage or picture would fail it.
   A short copied English sentence would not. The PO's review stays the final check. Phase 2 will review the kana budget
   (built-in kana table).
8. **US-1.6.5**: a test enforces that every fixture file is declared in `tests/fixtures/MANIFEST.json` with the script that
   generates it. Whether the fixture is "synthetic" is checked in the PO review.
9. **Browsers in automated tests**: the automated tests use Chromium in phone (Pixel 7) and desktop windows. This covers
   Chrome on Android and Chrome/Edge on Windows at the engine level. The real Edge and real Android Chrome are checked at the
   demo.
10. **US-1.1.3 "without zooming"** is read as: the page sets `width=device-width, initial-scale=1`, does not disable user
    zoom, and has no horizontal overflow at 412 px and at 1280 px.
11. **The demo push (US-1.4.8)** needs a version with a new label. Any new commit changes the label (commit id and build
    time). The design proposes that the orchestrator push one commit "Phase 1 demo: v0.1.1" that only bumps
    `package.json` to `0.1.1`, so the change is easy to see. This commit belongs to no ticket. Please confirm it is allowed
    under Q-23 / US-1.7.6.
12. **US-1.7.2 "any branch"**: the workflow runs the checks on pushes to every branch, but deploys only from `main` (GitHub's
    `github-pages` environment also accepts only the default branch). Under Q-23 only `main` is pushed, so other branches
    would not normally exist.
13. **Heads-up for later phases (no action now)**: (a) should Settings (session sizes, T0/T10, lesson pickers) be synced
    between devices or stay per device? (b) R39 "stays unlocked" needs a stored unlock event, which the data model sketch
    includes. (c) Pictures and grammar explanations make the content pack bigger, which matters for the Drive transfer in
    Phase 5.
14. Environment: the Playwright browser download worked on this PC in the spike, with no certificate errors. TypeScript 7.1.2
    is replaced by 6.0.3 because typescript-eslint 8.76 supports only `typescript <6.1.0` (ADR-001). This changes no
    behaviour.
15. **US-1.7.3 (demo)** cannot be shown on `main` without breaking Q-23 / US-1.7.6: making the checks fail on `main` means
    pushing work that is not accepted. The design proves it by structure instead: the deploy job `needs` the check job, and a
    workflow test checks this. The PO also points to any red run that happens during Phase 1, whose deploy job will show
    "skipped". If a live demo is wanted, the only safe way is a throwaway branch with a failing test. That shows the red check,
    but not the "no deploy from main" part. Please say whether this evidence is enough.
