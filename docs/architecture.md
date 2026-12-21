# Flashcardo — Architecture

Version: Phase 5 design (2026-12-20; Phase 4 design 2026-12-20, Phase 3 design 2026-12-20, Phase 2 design 2026-12-19, Phase 1 design 2026-12-18). Owner: architect. Baseline: `PLAN.md` §2. Requirements: `docs/requirements.md` v1.0.
Decisions are recorded as ADRs in `docs/adr/`. This file describes the system as it is designed **now**: Phase 1 in detail,
later phases as a sketch that each phase's design will refine (with new ADRs where a choice is significant). Phase 2
(content pipeline) is detailed in §10. Questions for the PO are in §11, at the end (all decided).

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
│  │               Phase 1: version.ts (BuildInfo, formatVersionLabel). Phase 2: items.ts (item types),
│  │               writtenForm.ts (furigana segments, R36/R37.1). Later: scoring, pools, spacing, timer,
│  │               question formats, distractors, answer normalization, unlock rule.
│  ├─ content/     Phase 2: schema.ts (zod content-pack schema, shared with tools/), parsePack.ts, kana.ts (R25 table)
│  ├─ data/        Phase 2: contentRepository.ts (interface), db.ts (Dexie), dexieRepository.ts. Phase 3: events, projections
│  ├─ sync/        SyncPort + GoogleDriveAdapter + FakeAdapter (Phase 5)
│  ├─ ui/          React components and screens. Phase 1: App (home), UpdateBanner, global.css. Phase 2: routes,
│  │               AppShell, HomeScreen, ImportScreen, BrowseScreen, ItemDetailScreen, WrittenForm, RubyText
│  ├─ app/         composition root and browser adapters. Phase 1: buildInfo.ts, PwaRoot.tsx,
│  │               update/updateChecker.ts, update/useUpdatePrompt.ts
│  ├─ main.tsx     entry: mounts <App/> (dev) or <PwaRoot/> (production build)
│  └─ vite-env.d.ts ambient types (vite/client, vite-plugin-pwa/react, __BUILD_INFO__)
├─ tools/          Node CLIs, run with tsx. Existing: inspect-apkg.ts, inspect-gsr.ts, lib/{apkg-reader,gsr,text}.ts.
│                  Phase 1 adds: check-content-guard.ts, check-dist.ts, gen-icons.ts, wait-for-deploy.ts,
│                  lib/guard.ts, lib/dist-check.ts, icons/*.svg (icon sources)
│                  Phase 2 adds: build-content-pack.ts, fetch-kanjidic.ts, lib/pack/*.ts (pure pipeline steps)
├─ public/         static files copied to the build: favicon.svg, icons/*.png
├─ tests/
│  ├─ unit/        Vitest. Mirrors the source tree: unit/domain, unit/app, unit/ui, unit/tools, unit/project
│  ├─ e2e/         Playwright specs + harness (server.ts, fixtures.ts, helpers.ts, build-e2e.ts)
│  ├─ support/     Phase 2: generators of synthetic sources (tiny .apkg, GSR tree, KANJIDIC, pack) written to temp
│  │               dirs at test time, and the in-memory ContentRepository. Never committed outputs.
│  └─ fixtures/    synthetic fixtures only; every file declared in tests/fixtures/MANIFEST.json
├─ .github/workflows/ci.yml
├─ content-src/    GIT-IGNORED (deck, GSR clone, overrides)
└─ docs/           requirements, decisions, architecture, ADRs, tasks, reviews, discovery
```

**Dependency rule.** `domain` imports nothing from the other layers (enforced by ESLint `no-restricted-imports` and by a
separate `tsconfig.domain.json` that has no DOM library). `content` may import `domain` (and zod). `data` may import
`domain`, `content` and Dexie. `ui` may import `domain`, `content` and the **interface** module
`data/contentRepository.ts`, never Dexie (ESLint rule, T-2-09). `app` may import everything. `tools` may import
`src/domain` and `src/content` (pure code) but never `ui`/`app`/`data`.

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

Phase 2 additions (ADR-006, ADR-008, ADR-009), pinned exactly:

| Purpose | Package | Version | Where |
|---|---|---|---|
| Pack schema (app + tools) | zod | 4.6.7 | dependencies |
| Local storage | dexie | 4.4.7 | dependencies |
| Navigation | react-router | 8.5.5 | dependencies |
| IndexedDB in unit tests | fake-indexeddb | 6.2.9 | devDependencies |

No new dependency for KANJIDIC2 (`node:zlib` gunzip + regex), zstd test archives (`node:zlib` `zstdCompressSync`) or
hashing (`node:crypto`). Later (provisional): wanakana 5.3.1 (Phase 3/6).

**TypeScript projects** (`tsc -b` over a solution-style root `tsconfig.json`, no `composite`, all `noEmit`):

| Project | Includes | Libs / types | Module resolution |
|---|---|---|---|
| `tsconfig.app.json` | `src` | ES2023, DOM, DOM.Iterable · `vite/client` | bundler, `jsx: react-jsx` |
| `tsconfig.domain.json` | `src/domain` | **ES2023 only, `types: []`** (DOM use fails to compile) | bundler |
| `tsconfig.test.json` | `tests/unit`, `tests/support` (T-2-01), `src/vite-env.d.ts` | ES2023, DOM · `node`, `vite/client` | bundler, `jsx: react-jsx` |
| `tsconfig.node.json` | `vite.config.ts`, `playwright.config.ts`, `tests/e2e` (imports `tests/support`) | ES2023, DOM · `node` | bundler |
| `tsconfig.tools.json` (existing, extended) | `tools/**/*.ts` | ES2023 · `node` | NodeNext; **bundler from T-2-01**, so tools can import `src/content` and `src/domain` |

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
Items: the Phase 2 types in §10.1 replace the `Item` sketch below. Events: §12.2 and ADR-011 replace the event sketch
(schema 1: `sessionStarted`, `answer` with `outcome`, `learned`; reading and settings events come in Phases 4–6).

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
  meanings: string[];                  // words: English (deck); kanji: as the GSR fork gives them, English or French (D5 relaxed)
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
- Last activity (R3, R51): latest `ts` of any event of a session of that category, except the session's start.
- Projections are cached in IndexedDB and rebuilt from the log on import/sync.

## 6. Content pack (Phase 1 sketch, superseded by §10.2)
The Phase 1 sketch is kept as a record. The Phase 2 design (§10.2, ADR-006) keeps kana out of the pack, and it moves
readings, pictures and grammar to schema versions 2 and 3. Version 4 adds the kanji readings Genki does not teach (ADR-012 §6).
One JSON file `content-pack.json`, validated by a zod schema on import:
`{ schema: 1, builtAt, sources: { deckSha256, gsrCommit, gsrEnCommit }, items: Item[], readings: Reading[],
grammarExplanations: {id, html}[], pictures: {id, mime, base64}[], buildReport: {...counts} }`. Built on the PC by
`tools/build-content-pack.ts` from `content-src/` only; never committed (git-ignored, guarded). Imported in the app from a
file picker, stored in IndexedDB, uploaded to Drive appdata (Phase 5).

## 7. Sync protocol (sketch, Phase 5; PLAN §2.4). Designed in §14 (ADR-016, ADR-017); this sketch is kept as a record.
- Google Identity Services token client, scope `drive.appdata`, client id from `VITE_GOOGLE_CLIENT_ID`.
- Each device appends only to its own `events-<deviceId>.jsonl` in the appdata folder; it reads all `events-*.jsonl` files;
  merge = union by event `id`; projections recomputed. No write conflicts by construction.
- `content-pack.json` uploaded once from the PC; other devices download it when the local pack is missing or older.
- Triggers: app start, end of each session, "Sync now". Failures queue; the app never blocks on sync.
- OAuth origins: `http://localhost:5173` and `https://<user>.github.io` (the path `/flashcardo/` does not matter for origins).

## 8. Later phases (sketch)
| Phase | Design focus |
|---|---|
| 2 Content | Designed in §10 (ADR-006 … ADR-010). |
| 3 Engine | Designed in §12 (ADR-011 … ADR-013). |
| 4 Core UI | Designed in §13 (ADR-014, ADR-015). |
| 5 Sync | Designed in §14 (ADR-016, ADR-017). |
| 6 Reading | Designed in §15 (ADR-018, ADR-019). |
| 7 Grammar & polish | Designed in §16 (ADR-020, ADR-021). Grammar only, plus an accessibility and performance check (decisions.md 2026-12-20: no stats screen, no JSON backup). |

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

## 10. Phase 2 slice in detail: content pipeline (ADR-006 … ADR-010)

Scope (PLAN §3): .apkg parser (anki2 / anki21 / anki21b), kana table, kanji source, `build-content-pack` CLI, zod
schema, in-app importer, item browser. Demo: the user builds the pack on the PC, imports it, and browses every category.
Rules realised here (the data part; the question and display logic comes in Phases 3–4): R24, R25, R26, R27, R28, R29,
R31, R32, R34, R35, R36, R37 (data: `kanji[]`, segments, report count), R49 (data + detail view).

### 10.1 Item types (`src/domain/items.ts`, pure)
```ts
export type Category = 'kana' | 'kanji' | 'lesson' | 'reading';
export type StoredCategory = 'kanji' | 'lesson';            // what the pack carries in v1

export interface KanaItem {
  readonly id: string;                                      // 'kana:<kana>', e.g. 'kana:きゃ'
  readonly category: 'kana';
  readonly subtype: 'hiragana' | 'katakana';
  readonly group: 'basic' | 'voiced' | 'combined' | 'extended';
  readonly lesson: null;                                    // R25: no lesson
  readonly order: number;                                   // 0..227, R25 order
  readonly kana: string;
  readonly romaji: string;                                  // Hepburn as in Genki
}
export interface KanjiItem {
  readonly id: string;                                      // 'kanji:<char>'
  readonly category: 'kanji';
  readonly subtype: 'kanji';
  readonly lesson: number;                                  // 3..23
  readonly order: number;                                   // 0..316, Genki order
  readonly kanji: string;                                   // one character
  readonly on: readonly string[];                           // hiragana (R27)
  readonly kun: readonly string[];                          // hiragana stems (R27)
  readonly alsoRead?: readonly string[];                    // valid, not taught by Genki; never shown (ADR-012 §6)
  readonly meanings: readonly string[];                     // 1..3, GSR fork as is (English or French), KANJIDIC2 fallback (R26, ADR-007)
}
export interface WrittenSegment {                           // ADR-010
  readonly text: string;
  readonly reading?: string;                                // set iff kanji.length > 0
  readonly kanji: readonly string[];                        // kanji this reading covers (々 resolved)
}
export interface RubySegment {                              // example sentences (R49)
  readonly text: string;
  readonly ruby?: string;
  readonly mark?: true;                                     // the highlighted target word
}
export interface LessonItem {
  readonly id: string;                                      // 'lesson:deck:<noteId>' | 'lesson:ue:<h>' | 'lesson:rw:<h>'
  readonly category: 'lesson';
  readonly subtype: 'vocab' | 'expression';                 // 'grammar' arrives with schema v3 (Phase 7)
  readonly lesson: number;                                  // 0..23
  readonly order: number;                                   // unique in the category, R28/R29 order
  readonly source: 'deck' | 'ue' | 'rw';
  readonly written: string;                                 // kanji spelling if any, else kana (R36); decorations kept (R34)
  readonly reading: string;                                 // kana reading, decorations kept, hints removed
  readonly meanings: readonly string[];                     // ≥ 1, English (deck / jisho.js, R28)
  readonly hints: readonly string[];                        // R34, e.g. '+ negative'
  readonly transitivity?: 'tr' | 'intr';                    // R35
  readonly pos?: string;                                    // normalised deck Part, e.g. 'u-verb'
  readonly kanji: readonly string[];                        // R37.1: distinct kanji of `written`, 々 resolved
  readonly furigana: readonly WrittenSegment[];             // concatenated texts === written
  readonly example?: { readonly jp: readonly RubySegment[]; readonly en: string };   // deck words only (R49)
}
export type Item = KanaItem | KanjiItem | LessonItem;
```

### 10.2 Content pack, schema v1 (`src/content/schema.ts`, zod 4.6.7)
```ts
{
  format: 'flashcardo-content-pack',
  schemaVersion: 1,
  packId: string,              // 64 hex chars: SHA-256 of JSON.stringify({ kanji, lessons })
  builtAt: string,             // ISO 8601 UTC
  sources: {
    deck: { file: string, sha256: string, notes: number },
    gsr: { commit: string | null },              // git HEAD of content-src/gsr, null if unknown
    kanjidic: { sha256: string, created: string | null },   // <date_of_creation>
  },
  counts: Record<string, number>,                // build report counts (§10.4)
  kanji: KanjiItem[],          // 317 in Genki order
  lessons: LessonItem[],       // Genki order (lesson, then deck → UE → RW)
}
```
Validation beyond field types (one `superRefine`): ids unique and matching their category and source prefix,
`kanji` id === `'kanji:' + kanji`, `order` values 0..n−1 without gaps per category, readings only hiragana (and `ー`),
`furigana` texts joined === `written`, a segment has a reading iff its `kanji` is non-empty. `parseContentPack(text)`
returns `{ ok: true, pack }` or `{ ok: false, error: { kind, message, details } }` with kind `too-large` (> 64 MiB),
`not-json`, `not-a-pack` (no `format` match), `wrong-version` (asks for a rebuild), `invalid` (the first 5 zod issues as
`path: message`). Versioning: schema 2 (Phase 6) adds `readings` and `assets`, schema 3 (Phase 7) adds grammar. The app
accepts only the current version (ADR-006).

**Kanas** are not in the pack: `src/content/kana.ts` exports `KANA_ITEMS: readonly KanaItem[]` (228 items, R25 order and
rōmaji). It adds about 313 kana characters to the published app, within the 1,500-kana budget of the dist check
(ADR-004). No budget change is needed.

### 10.3 Pipeline (`npm run build-content-pack`, PC only)
```
tools/build-content-pack.ts (CLI: args, file I/O, exit codes)
  └─ tools/lib/pack/build.ts  buildContentPack(paths) → { pack, report }
       ├─ readApkg (tools/lib/apkg-reader.ts) → deckNotesOf → parseDeckNote ×1240 → orderDeckWords      (deck.ts)
       ├─ listLessonPages (tools/lib/gsr.ts) → kanjiCurriculum (readings + meanings pages)               (kanji.ts)
       ├─ gunzip + parseKanjidic → kanjiItems(curriculum, kanjidic, overrides)                          (kanjidic.ts, kanji.ts)
       ├─ readJisho (tools/lib/gsr.ts) → extraWords(entries, deck keys)                                 (extra.ts)
       ├─ segmentWrittenForm / kanjiOfWritten (src/domain/writtenForm.ts) per Lessons word              (assemble.ts)
       └─ assemblePack → ContentPackSchema.parse → content-src/build/content-pack.json + build-report.md
```
- Inputs (defaults, all under the git-ignored `content-src/`): the single `decks/*.apkg`, `gsr/` (fork), `kanjidic/kanjidic2.xml.gz`,
  optional `overrides/kanji-meanings.json` and `overrides/furigana.json`. Output: `content-src/build/`. The CLI refuses
  an `--out` outside `content-src/`, so a pack can never land in a tracked folder.
- `content-src/gsr-en/` is **not** read: its exercise pages are removed, and its `jisho.js` is identical to the fork's.
  ADR-007 has the facts and the kanji-meaning decision.
- Kanji meanings (ADR-007, R26): override → the fork's meanings page of the lesson (the `meanings: true` kanji page whose
  key set equals the readings page's; exactly one per lesson) split on `;`, at most 3, text as is (French L3–L12, English
  L13–L23) → KANJIDIC2 English meanings (fallback, expected 0 on the real sources) → build error. No built-in fallback.
- Deck parsing, ordering, the expression heuristic, hint extraction, transitivity, dedup and ids follow ADR-006 exactly.
  Example sentences: `parseRubyHtml(html) → RubySegment[]` (`<ruby>base<rt>r</rt></ruby>`, `<font …>` = mark, other tags
  dropped, entities decoded, adjacent plain segments with the same mark merged).
- Furigana segmentation: ADR-010. Candidate readings for a kanji = its Genki on + kun (if it is a Kanjis item) plus its
  KANJIDIC2 on (to hiragana) and kun (stem).
- Deterministic output: the same inputs give a byte-identical file except `builtAt`. `packId` excludes `builtAt`.

### 10.4 Build report (`content-src/build/build-report.md` and `pack.counts`)
Counts only. Warnings may name an item id (never a gloss). Keys: `kanji`, `kanjiWithoutReadings`,
`kanjiMeaningsFromOverride`, `kanjiMeaningsFromFork`, `kanjiMeaningsFromKanjidic`, `lessonItems`, `deckWords`,
`deckVocab`, `deckExpressions`, `usefulExpressions`, `readingWords`, `extraSkippedAsDeckWord`, `extraMergedDuplicates`,
`wordsWithKanji`, `wordsWithOnlyGenkiKanji` (R37.2 upper bound), `deckWordsWithKanji`, `deckWordsWithOnlyGenkiKanji`,
`furiganaPerKanji`, `furiganaPerRun`, `furiganaWholeWord`, `deckWordsWithExample`, `transitivityTr`,
`transitivityIntr`, `wordsWithHints`. Plus a per-lesson table (deck / UE / RW / kanji) and the list of item ids that fell
back to whole-word furigana. Expected on the real sources (probe 2026-12-19): 317 kanji, 1,240 deck words, about 231
Useful Expressions and about 338 reading-passage words after the dedup (see §11 note N-1).

### 10.5 Local storage (ADR-008)
Dexie DB `flashcardo`, `version(1)`: `meta: 'key'`, `items: 'id, category, [category+order], [category+lesson]'`.
```ts
// src/data/contentRepository.ts (interface only; no Dexie import)
export interface PackInfo {
  readonly packId: string; readonly schemaVersion: number; readonly builtAt: string; readonly importedAt: string;
  readonly counts: Readonly<Record<string, number>>; readonly kanjiCount: number; readonly lessonCount: number;
}
export interface ItemPageQuery { readonly category: 'kana' | 'kanji' | 'lesson'; readonly lesson?: number;
  readonly offset: number; readonly limit: number }
export interface ContentRepository {
  getPackInfo(): Promise<PackInfo | null>;
  replacePack(pack: ContentPack): Promise<PackInfo>;            // one rw transaction (meta + items)
  countItems(category: 'kana' | 'kanji' | 'lesson', lesson?: number): Promise<number>;
  listItems(query: ItemPageQuery): Promise<Item[]>;             // ordered by `order`
  lessonsOf(category: 'kanji' | 'lesson'): Promise<number[]>;   // ascending, distinct
  getItem(id: string): Promise<Item | null>;
}
```
Kana requests are answered from `KANA_ITEMS` by both implementations (`src/data/kanaPages.ts` helper), so the Kanas
category works with no pack. `createDexieRepository(db, now: () => Date)` is the app's implementation.
`createMemoryRepository(now)` (`tests/support/memory-repository.ts`) is for component tests.

### 10.6 Screens and navigation (ADR-009)
| Route | Screen | Content |
|---|---|---|
| `#/` | HomeScreen | h1 "Hello Flashcardo" (kept from Phase 1), section "Content": no pack → "No content pack imported yet." + link "Import content pack"; pack → "Content pack: N kanji, N Lessons items · built <date>" + links "Browse items", "Import another pack". Link "Browse items" also without a pack (Kanas work). |
| `#/import` | ImportScreen | file input (`.json`), then the summary of the chosen pack (kanji, Lessons items split vocab/expressions, built date, short pack id) and the current pack if any, then buttons "Import" / "Cancel". Errors in a `role="alert"` box with the message and up to 5 details. Success: "Content pack imported." + "Browse items". |
| `#/browse/:category` | BrowseScreen | tabs Kanas · Kanjis · Lessons · Reading (R1 names), total count, lesson filter (Kanjis, Lessons), pages of 50 with "Show more" (Kanjis, Lessons). Kanas: gojūon grids, one script per page (`KanaChart.tsx`, layout in `kanaGrids.ts`; user requests 2026-12-20): a Hiragana | Katakana switch (`?script=katakana`, default and fallback Hiragana; the detail back link keeps it); Hiragana shows Basic · Voiced · Combined (104), Katakana the same plus Extended (124); one row per consonant, one column per vowel a i u e o (combined: ya yu yo), empty cells where no kana exists; each tile kana + rōmaji. Rows: kanji + meanings + lesson · written form (with furigana) + reading + meanings + "expression" label + lesson. Reading tab: "Readings will be added in a later version." Without a pack, Kanjis/Lessons say "Import a content pack to see these items." with a link. |
| `#/browse/:category/:itemId` | ItemDetailScreen | every field of the item. Lessons: written form with furigana, reading, meanings with "(tr.)"/"(intr.)" (R35), hints (R34), "expression" label (R31), lesson, source ("Genki vocabulary list" / "Useful Expressions" / "Reading passage"), example sentence with its furigana and the target word emphasised, and the English (R49). Unknown id: "Item not found." |
| anything else | NotFound | "Page not found." + link home |

`AppShell` (layout route) = header nav (Home, Browse, Import), `<Outlet/>`, version label, UpdateBanner. The router is
created once in `src/main.tsx` from `appRoutes` (`src/ui/routes.tsx`). Version label, update state and repository reach
the screens through `AppServicesContext`. Japanese text is
rendered by React only (`<ruby>`/`<rt>` elements, never `dangerouslySetInnerHTML`; a unit test scans `src/`). Furigana
display rule (pure, `src/domain/writtenForm.ts`): `furiganaVisible(segment, isLearned)`. Phase 2 passes
`isLearned = () => false` because nothing is learned yet. Phase 4 passes the real learned set (R36).

### 10.7 Tests and fixtures
- Generators in `tests/support/` write **synthetic** sources into a temp dir at test time: `makeApkg` (anki2, anki21 +
  dummy anki2, anki21b zstd + dummy), `writeGsrTree` (kanji readings and meanings pages + `jisho.js`), `makeKanjidicXml` (gzip),
  `makeSyntheticPack`. Words are invented or common dictionary words (山 やま "mountain") with invented glosses (English-
  and French-like for kanji meanings). Nothing is copied from the deck or GSR. No generated file is committed, so `tests/fixtures/MANIFEST.json` stays unchanged.
- Test titles cite R-numbers (`'R28: …'`). T-2-13 adds a traceability test: every Phase 2 rule (R24–R29, R31, R32,
  R34–R37, R49) is cited by at least one test title.
- Coverage thresholds (vite.config): `src/domain/**` 95 % (unchanged), plus 90 % for `src/content/**`, `src/data/**`
  and `tools/lib/pack/**`.
- E2E (`tests/e2e/content.spec.ts`): import a synthetic pack through the file input, browse all four tabs, open a detail
  page, reload (the pack persists), offline start shows the pack, and a non-pack file is rejected with nothing changed.

### 10.8 Ticket map
| Ticket | Title | Depends on |
|---|---|---|
| T-2-01 | Dependencies, tsconfig for tools/support, item types and pack schema | — |
| T-2-02 | Built-in kana table (228 items) | T-2-01 |
| T-2-03 | Synthetic .apkg generator and reader tests for anki2 / anki21 / anki21b | T-2-01 |
| T-2-04 | Deck notes → Lessons words (clean, hints, transitivity, expression, order, example) | T-2-03 |
| T-2-05 | Kanji curriculum and meanings (GSR fork) + KANJIDIC2 (download tool, parser, fallback) → Kanjis items | T-2-01 |
| T-2-06 | Extra Lessons words from jisho.js (Useful Expressions, reading passages, dedup) | T-2-04, T-2-05 |
| T-2-07 | Written-form furigana segmentation (pure domain) | T-2-01 |
| T-2-08 | Pack assembly and `build-content-pack` CLI with build report | T-2-05, T-2-06, T-2-07 |
| T-2-09 | Dexie DB and content repository | T-2-02 |
| T-2-10 | Router, AppShell, home content status | T-2-09 |
| T-2-11 | Import screen | T-2-10 |
| T-2-12 | Item browser and item detail | T-2-10 |
| T-2-13 | Phase 2 closure: e2e content flow, traceability, README credits, real-pack run | T-2-08, T-2-11, T-2-12 |

## 11. Questions for the PO (all decided)

Process (fast track, 2026-12-19): only blocking points go to the PO. Choices I could make myself are in ADR-006 … ADR-010.

**Q-A — decided 2026-12-19 (user: "GSR source after the English GSR takedown"; PO: "PO decisions (fast track, Phase 2
blocking points)", `docs/po/decisions.md`). Source of the grammar text (R30.2, R52.4).** The English clone
(`content-src/gsr-en/`, current HEAD) has removed every exercise page and its grammar index at the publisher's request.
Decision: grammar instructions, page titles and grammar-index explanations come from the **French fork** as is, English
or French, with **no language check** and no translation (D5 relaxed for GSR content; the app's own interface stays in
English). The grammar point's name drops a leading "Lesson n" or "Leçon n" (R52.4.1). A page with no instruction shows the
cue without one and is named in the build report (R30.2). Reading pages (R38, Phase 6) also come from the fork. The
architect's earlier options (a) English-language filter and (b) no grammar text are superseded. Applied in §8 (Phase 6/7
rows); the Phase 6 and Phase 7 designs detail it.

**Non-blocking notes (decided in the design, for the PO's final review):**
- N-1. R29 estimates "about 870" reading-passage entries and "about 2,330" words and expressions. The GSR dictionary has
  445 entries labelled `読L<n>-I/II/III` (338 left after the dedup against the deck) and 305 Useful Expressions entries
  (about 231 left; R29 says 222). The design implements the rule as written, so Lessons will hold about **1,810 words and
  expressions** (+ 218 grammar items in Phase 7). R29 itself says the build report gives the exact totals.
  **PO 2026-12-19: accepted, no change.** Only `読L<n>-I/II/III` are reading-passage words; `ワークブック読L<n>` (Workbook,
  54 labels) and `読L<n>-漢字表` (kanji table, Q-1) are excluded (ADR-006, T-2-06 has a test for each).
- N-2. ~~R26: all 317 meanings come from KANJIDIC2.~~ **Superseded 2026-12-19**: kanji meanings come from the fork's
  meanings pages as is (French L3–L12, English L13–L23); KANJIDIC2 is only the fallback for a kanji with no meaning there
  (expected 0), and the private override file still wins (ADR-007, revised).
- N-3. The kanji `々` (L12) has no Genki reading in the source. It is a Kanjis item without readings and never gets the
  kanji → reading format (ADR-007). Its meaning comes from the fork like every other kanji (no built-in fallback).
- N-4. R29 "in source order" for Useful Expressions and reading-passage words means the order of the GSR dictionary
  file, which is the only source of these entries (ADR-006).

**Applied 2026-12-19** (GSR-source decisions: decisions.md "GSR source after the English GSR takedown" and "PO decisions
(fast track, Phase 2 blocking points)"; requirements change log D5, R26, R30.2, R52.2, R52.4, §15): ADR-007 revised
(fork meanings, KANJIDIC2 fallback, no built-in `々` meaning); ADR-006 (gsr-en not read, Workbook labels excluded,
pipeline diagram, `counts` at the pack's top level as in §10.2 and the T-2-01 code); T-2-05 rewritten (meanings pages by key-set match, facts checked in `content-src/gsr`; top note with
the two wording touch-ups to T-2-01's code); T-2-06 (R29 label rule + test); T-2-08 (synthetic meanings pages, report
keys); T-2-12 (test title); T-2-13 (README credits, demo step 5); this file (§5, §8, §10.1, §10.3, §10.4, §10.7, §11).
T-2-01 was not touched.

## 12. Phase 3 slice in detail: the engine (ADR-011 … ADR-013)

Scope (PLAN §3): `src/domain` holds every learning rule as pure, deterministic functions with ≥ 95 % coverage. The clock
and the randomness are injected (`Clock`, `Rng` in `src/domain/types.ts`). No storage and no UI in this phase. Phase 4
stores the events (Dexie) and builds the screens on these functions. Demo (fast track: no gate): the rule-by-rule test
report `docs/reviews/phase-3-rules-report.md`, written by `npm run rules-report`.

Rules realised here: R2, R3, R4 (status), R13–R16, R43 (score), R17, R18, R44, R45, R46 (pools and sizes), R19–R21,
R25, R27, R37 (formats), R33, R34, R35, R36 (option faces), R50 (options), R22, R23, R30.1, R47 (timer values,
colours, feedback delay), R48 (learning plan), R39 (reading unlock counts), R40 (typed-answer matching). R30 grammar
questions, R41/R42 reading grading and R52 cards come in Phases 6–7.

### 12.1 Modules (`src/domain/`)
| File | Content | Rules |
|---|---|---|
| `random.ts` | `seededRng` (mulberry32), `randomInt`, `pickOne`, `shuffle`, `weightedSample` (without replacement) | ADR-013 |
| `score.ts` | score constants, `scoreAfterQuizAnswer`, `isKnown` | R4, R13–R16, R43 |
| `settings.ts` | `EngineSettings`, `DEFAULT_SETTINGS`, `SETTING_LIMITS`, `validateSettings` | R46, R47, R48.1 |
| `timer.ts` | `timeAllowedMs`, `timerColour`, `secondsLeftLabel`, `CORRECT_FEEDBACK_MS` | R22, R23, R30.1, R47 |
| `events.ts` | progress event types (schema 1), `compareEvents` | ADR-011 |
| `progress.ts` | `projectProgress`, `scoreOf`, `isLearned`, `categoryStatus`, `recentlyAskedItems` | R2, R3, R4, R13–R16, R43, R44 |
| `pools.ts` | `revisionCandidates`, `quizCandidates`, `planPractice` | R11, R12, R17, R18, R44, R45, R46 |
| `formats.ts` | `QuestionFormat`, `formatsFor`, `meaningText` | R19–R21, R25, R27, R35, R37 |
| `distractors.ts` | `pickDistractors` (R33 key sets, nearest lessons first, script groups) | R25, R27, R33, R50 |
| `questions.ts` | `Face`, `Option`, `Question`, `buildQuestion` | R19–R21, R27, R34, R36, R37, R50 |
| `learning.ts` | `nextItemsToLearn`, `weakOlderItems`, `planLearningChecks` | R10, R48 |
| `readingRules.ts` | `itemsLeftToUnlock`, `normalizeTypedAnswer`, `typedAnswerMatches` | R39, R40 |

### 12.2 Progress = events, everything else = projections (ADR-011)
Schema 1 events: `sessionStarted { sessionId, category, mode: 'learn' | 'revise' | 'quiz' }`,
`answer { sessionId, itemId, outcome: 'correct' | 'wrong' | 'timeout' }`, `learned { sessionId, itemIds }`. Each has
`id` (unique, from the app), `ts` (ms, from the injected clock) and `device`. `projectProgress(events)` removes
duplicate ids (sync is a union), sorts by `(ts, id)` and replays:
- score: only answers of a `quiz` session change it: +1 / −2 / −2 for a time-out, clamped 0..10, from 0 (R13–R16, R43);
- learned: the first `learned` event of an item (a second one, e.g. from another device, changes nothing);
- last asked (R48.2 ties): the latest answer of the item in any mode;
- sessions: per session its category, mode, start and the items it asked (items with at least one answer);
- last activity (R3): the latest event `ts` of each category's sessions, not counting `sessionStarted`.
`recentlyAskedItems(progress, category)` = the items asked in the last 4 revise/quiz sessions of the category that asked
at least one item (R44: an interrupted session counts with what it asked).

### 12.3 Practice sessions (R45, R46)
`planPractice(mode, categoryItemIds, progress, settings, rng)` returns `{ kind: 'empty' }` or
`{ kind: 'ready', itemIds }`. Revision candidates: learned, score < 10, weight 3 when score ≤ 7 and 1 when 8 or 9.
Quiz candidates: learned, weight 1. In both, an item with score ≥ 8 that is in `recentlyAskedItems` is left out. The
draw is `weightedSample` without replacement (each item at most once), of size min(setting, candidates).

### 12.4 Questions (ADR-012)
Formats: kana `kana-to-romaji`, `romaji-to-kana`; kanji `kanji-to-meaning`, `meaning-to-kanji`, `kanji-to-reading`
(only with at least one reading; `々` has none); words and expressions `word-to-meaning`, `meaning-to-word`,
`written-to-reading` (only when the written form has kanji and every one is a learned Kanjis item; a kanji Genki never
teaches is never learned, so R37.2 follows). `buildQuestion(item, ctx, rng)` picks a random valid format (R50), builds
the prompt face, the correct option and 3 distractors, and shuffles the 4 options. A face is data, not markup:
`word` faces carry the furigana segments and a `furigana` flag (false only in the `written-to-reading` prompt, R36);
`meaning` faces carry the meaning text with "(tr.)" / "(intr.)" (R35) and never the hints, which travel on the
question (R34). The UI (Phase 4) renders faces with `WrittenForm` and the learned-kanji predicate.

Distractors (R33, R50): candidates are the category's items of the same subtype (kana: same script; basic and extended
katakana together), other than the target, that have the field the format needs. They are grouped by lesson distance
(own lesson, ±1, ±2, …; kana have one group), shuffled within each group, and taken in order while valid. A candidate is
**invalid** when its option text is already an option, when its answer is a correct answer for the prompt (any item
whose prompt keys meet the target's prompt keys counts: e.g. じ and ぢ for "ji"), or, for words, when it shares the
written form, the reading or any meaning sense with the target. Kanji readings: the correct option is one random reading
of the target; a distractor shows one random reading of its kanji that is not a reading of the target (R27).

### 12.5 Learning (R48)
`nextItemsToLearn(categoryItems, progress, n, fromLesson)`: the first n unlearned items in Genki order; with a start
lesson, those from that lesson on first, then the earliest unlearned ones. `weakOlderItems(categoryItems, progress)`: the
3 learned items with the lowest scores, ties by least recently asked (never asked first), then Genki order.
`planLearningChecks(newItems, weakItems, rng)`: every new and weak item once, shuffled. The `learned` event is written by
the UI at the result screen (Phase 4).

### 12.6 Timer (R22, R23, R30.1, R47)
`timeAllowedMs(score, settings, kind)` = (T0 − (T0 − T10) × score / 10) s, × 2 for grammar, in whole ms.
`timerColour(remainingMs, allowedMs)`: green above 75 % left, yellow above 50 %, orange above 25 %, red at 25 % or less.
`secondsLeftLabel(ms)` = "⌈ms / 1000⌉ s", never negative. `CORRECT_FEEDBACK_MS = 1200` (R47.1).

### 12.7 Reading rules usable now (R39, R40)
`itemsLeftToUnlock(lesson, items, isLearned)` gives the counts still to learn per category (all kana; kanji and Lessons
items of lessons 1..N). `normalizeTypedAnswer` applies NFKC (full/half width), lower case, katakana → hiragana, removes
。、 and trims; `typedAnswerMatches(given, accepted)` is false for an empty answer. Phase 6 wires them to readings.

### 12.8 Tests
Unit tests per module with synthetic items (`tests/support/make-items.ts`). Property-style tests run each invariant over
many seeds of `seededRng` (ADR-013): options always 4 distinct, exactly one correct, never ambiguous (R33); samples never
repeat an item; scores stay in 0..10. `npm run rules-report` runs the domain tests with Vitest's JSON reporter and
writes, per R-number of Phase 3, the test titles and their results.

### 12.9 Ticket map
| Ticket | Title | Depends on |
|---|---|---|
| T-3-01 | Seeded randomness, score rules, engine settings | — |
| T-3-02 | Timer values, colours and countdown label | T-3-01 |
| T-3-03 | Progress events and projections | T-3-01 |
| T-3-04 | Revision and Quiz pools and session plans | T-3-03 |
| T-3-05 | Question formats and meaning text | T-3-01 |
| T-3-06 | Distractors and question building | T-3-05 |
| T-3-07 | Learning session plan | T-3-03, T-3-06 |
| T-3-08 | Reading unlock counts and typed-answer matching | T-3-03 |
| T-3-09 | Phase 3 closure: traceability, rules report, property tests | all |

## 13. Phase 4 slice in detail: core UI (ADR-014, ADR-015)

Scope (PLAN §3): Home (4 tiles), Learn, Revise, Quiz, TimerBar, answer feedback, Settings, dark mode. Goal: usable daily
on the PC (fast track: no demo gate; the final demo comes after Phase 7). The Phase 3 engine is wired as is. No new
dependency.

Rules realised here (UI and storage side): R1, R2, R3, R4, R51 (tiles); R10, R43, R48, R49, R52.1–3 (Learning); R11–R15,
R17, R18, R44–R46 (Revision and Quiz sessions and their stored answers); R19–R21, R25, R27, R34–R37 (questions on
screen, furigana from the real learned set); R22, R23, R47 (timer bar and feedback). R42 (Reading tile buttons) and the
reading content come in Phase 6, R30/R52.4 (grammar) in Phase 7: the Reading tile is shown (R1) with its buttons disabled.

### 13.1 Storage (ADR-014)
Dexie `version(2)` adds two tables and keeps `meta` and `items`:
- `events: 'id, ts'`: the progress events of ADR-011, one row per event, stored **as each event happens** (a session
  left early keeps what it recorded, R44). `put` by id, so storing the same event twice changes nothing (sync union).
- `local: 'key'`: per-device rows `{ key: 'device', value: string }` (the device id, made once) and
  `{ key: 'settings', value: EngineSettings }`. Settings stay per device in Phase 4; Phase 5 decides whether they sync.
- The theme choice (`'system' | 'light' | 'dark'`) is kept in `localStorage['flashcardo.theme']`, read synchronously at
  start-up so the first paint already has the right colours.

```ts
// src/data/progressRepository.ts (interface only)
export interface ProgressRepository {
  listEvents(): Promise<ProgressEvent[]>;            // every stored event, any order
  appendEvent(event: ProgressEvent): Promise<void>;  // same id again → no change
  deviceId(): Promise<string>;                       // made once with newId(), then stable
  getSettings(): Promise<EngineSettings>;            // DEFAULT_SETTINGS when none stored or the stored one is invalid
  saveSettings(settings: EngineSettings): Promise<void>; // rejects settings that validateSettings refuses
}
// ContentRepository gains (both implementations, contract-tested):
listAllItems(category: 'kana' | 'kanji' | 'lesson'): Promise<Item[]>;   // Genki order
listItemIds(category: 'kana' | 'kanji' | 'lesson'): Promise<string[]>;  // Genki order
```

### 13.2 Services and composition (ADR-014)
`AppServices` gains `progress: ProgressRepository`, `clock: Clock`, `rng: Rng`, `newId: () => string` and
`theme: ThemeStore`. The app (`src/main.tsx`, `src/app/`) passes `systemClock` (`Date.now`), `cryptoRng()`
(`crypto.getRandomValues`, ADR-013), `crypto.randomUUID` and `localThemeStore(window)`. Component tests pass a fixed
clock, `seededRng(n)`, a counter for ids and in-memory repositories (`tests/support/`). Nothing under `src/ui` reads the
system clock, `Math.random`, `localStorage` or IndexedDB directly (an ESLint rule for `src/ui` forbids `Date.now`,
`Math.random`, `localStorage` and `dexie`).

`useStudyData()` (src/ui/study/useStudyData.ts) loads the events once and returns `{ events, progress, isKanjiLearned }`
(`projectProgress`, and `kanji => isLearned(progress, 'kanji:' + kanji)`). The Browse and detail screens now pass this
predicate to `WrittenForm` (R36), replacing Phase 2's `() => false`.

`createSessionRecorder(deps, category, mode)` (src/ui/study/recorder.ts) makes and stores the events of one session:
`start()` → `sessionStarted`, `answer(itemId, outcome)` → `answer`, `learned(itemIds)` → `learned`. Each returns the
event it stored, so the screen can add it to its in-memory list without reading the log again.

### 13.3 Screens and routes
| Route | Screen | Content |
|---|---|---|
| `#/` | HomeScreen | h1 "Hello Flashcardo" (US-1.1.1 cites it), a list of 4 category tiles (R1), then the Phase 2 content-pack section. Tile (R51): name, "K / T known" (R2, R4), a progress bar (`role="progressbar"`, value K, max T), "Last activity: 2 days ago" or "Never" (R3), links Learn / Revise / Quiz. Kanjis and Lessons without a pack: "Import a content pack to study Kanjis." and a link instead of the buttons. Reading tile: name, "Readings come in a later version.", disabled buttons "New reading" and "Redo" (R42 in Phase 6). |
| `#/learn/:category` | LearnScreen | R48: the next N unlearned items (R46, R48.1 start lesson) as Learn cards (R52.1–3, R49), "Next" per card, then untimed checks (every new item once, mixed with the 3 weak older items), then the result screen, which stores the `learned` event (R48.3, R43). Nothing left: "You have learned every item in Kanas." |
| `#/revise/:category`, `#/quiz/:category` | PracticeScreen | `planPractice` (R45, R46, R18/R44): empty → a message ("Learn some items first." when nothing is learned, else "Nothing to revise right now: every learned item is perfect or resting."); else one question per item with the timer bar (R22, R23, R47), feedback (R47.1–3), each answer stored at once, "End session" (keeps what was answered, R44), then the result screen (correct / asked; in Quiz each item's score before → after, R13–R15). |
| `#/settings` | SettingsScreen | session sizes (R46), T0/T10 (R47), Kanjis and Lessons start lessons (R48.1), theme (System / Light / Dark). "Save settings" validates with `validateSettings`, shows each problem next to its field, and stores only valid settings. The theme applies at once. |
| `kana`, `kanji`, `lesson` only | | `reading` or an unknown category on the study routes shows "Page not found." |

Header navigation: Home, Browse, Settings, Import. The study screens keep it (leaving is allowed; R44, R48.3 say what a
left session keeps).

### 13.4 Questions, timer and feedback (ADR-015)
- `FaceView` renders a `Face` (ADR-012): kana, kanji and readings in Japanese type (`lang="ja"`), rōmaji and meanings
  as text, words through `WrittenForm` with the learned-kanji predicate and the face's `furigana` flag (R36, R37).
- `QuestionView` shows an instruction per format, the prompt face, the hints (R34), and 4 option buttons. Keys 1–4 choose
  an option and Enter or Space continues (PC use). After an answer the buttons are disabled; the chosen option is marked
  correct or wrong and the correct one is highlighted (`data-result="correct" | "wrong" | "answer"`), with a status line:
  "Correct!", "Wrong: the answer is highlighted." or "Time is up: the answer is highlighted." (R47).
- Advance: correct → next question after `CORRECT_FEEDBACK_MS` (1.2 s, R47.1); wrong or time-out → a "Continue"
  button, no auto-advance (R47.2, R47.3). Learning checks use the same feedback, untimed (R48.2).
- `TimerBar` (Revision and Quiz only): fixed at the top, full width, `role="timer"`, a fill whose width is the share of
  time left and whose colour is `timerColour` (exposed as `data-colour`), and the label `secondsLeftLabel` ("7 s"). It
  repaints on `requestAnimationFrame` from the injected clock; the time-out itself is one `setTimeout(allowedMs)`, so it
  fires even when frames are throttled. The time allowed is `timeAllowedMs(score, settings)` (R23, R47). The bar stops
  when the question is answered.
- Pure helpers (`src/ui/study/feedback.ts`): `outcomeOf(question, chosenIndex | null)`, `autoAdvanceMs(outcome)`,
  `instructionOf(format)`. Unit-tested in node.

### 13.5 Dark mode and tokens (ADR-002, ADR-015)
`global.css` keeps the light tokens on `:root` and adds a dark set under `[data-theme="dark"]` and under
`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }`, plus `color-scheme`. New tokens: timer
colours (`--timer-green|yellow|orange|red`), feedback (`--color-correct`, `--color-wrong`, their soft backgrounds),
`--color-track`. `ThemeStore.choose(choice)` stores the choice and sets or removes `data-theme` on `<html>`.

### 13.6 Tests
- Component tests (jsdom) per screen with the memory repositories, a fixed clock, `seededRng` and Vitest fake timers
  (`toFake` includes `requestAnimationFrame`, `setTimeout`, `Date`). Titles cite R-numbers.
- E2E (`tests/e2e/study.spec.ts`, projects `pixel7` and `desktop`): synthetic pack import, a Kanas Learning session to its
  result, the Home tile after it, a Revision with a time-out (Playwright `page.clock`, no real wait), a Quiz whose
  correct and wrong answers change the result screen's scores, Settings saved and kept after a reload, dark theme. The
  e2e helper answers kana questions from `KANA_ITEMS` (it reads the prompt and `data-format`).
- T-4-08 adds the Phase 4 traceability test: each Phase 4 rule is cited by a UI, data, app or e2e test title.

### 13.7 Ticket map
| Ticket | Title | Depends on |
|---|---|---|
| T-4-01 | Progress storage (Dexie v2: events, device id, settings) and whole-category item reads | — |
| T-4-02 | Study services: clock, RNG, ids, theme store, study data hook, session recorder; real furigana in Browse | T-4-01 |
| T-4-03 | Settings screen and dark mode | T-4-02 |
| T-4-04 | Home: the four category tiles | T-4-02 |
| T-4-05 | Question view, timer bar and answer feedback | T-4-02 |
| T-4-06 | Revision and Quiz sessions | T-4-03, T-4-05 |
| T-4-07 | Learning sessions: Learn cards, checks, result | T-4-03, T-4-05 |
| T-4-08 | Phase 4 closure: e2e study flows, traceability | T-4-04, T-4-06, T-4-07 |

## 14. Phase 5 slice in detail: sync through Google Drive (ADR-016, ADR-017)

Scope (PLAN §3): Drive adapter, per-device event files, merge, content-pack transfer, sync status UI. Goal: learn on the
PC, quiz on the phone, see the same scores (fast track: the demo comes after Phase 7). Rules realised here: D3 (progress
synced through a file in the user's Google Drive), R24 (the content pack travels only through the user's Drive, never
through the public app or git), R46 with the 2026-12-20 decision (engine settings sync, the newest save wins; the theme
stays per device). No new npm dependency; one external script, Google Identity Services (ADR-017).

### 14.1 What lives in Drive (ADR-016)
All files are in the app's hidden `appDataFolder` (scope `drive.appdata`: Flashcardo cannot see the user's other files).
| File | Written by | Content |
|---|---|---|
| `events.<device>.<yyyy-mm>.jsonl` | that device only | its own events of that UTC month, one JSON event per line, in `compareEvents` order; `appProperties.count` = number of lines |
| `settings.<device>.json` | that device only | `{ "format": "flashcardo-settings", "version": 1, "savedAt": <ms>, "settings": EngineSettings }`; `appProperties.savedAt` |
| `content-pack.json` | the device that has the newest pack | the pack as imported (validated again on download); `appProperties.packId`, `appProperties.builtAt` |

Merge rules: events are a **union by id** (each device writes only its own files, so there is no write conflict). The
settings with the largest `savedAt` win (a tie goes to the larger settings text, ADR-016 §4). The pack with the later `builtAt` wins
(then the larger `packId`); a device with no pack takes the remote one. Everything read from Drive is validated before
use: events by a zod schema (a bad line is skipped and counted), settings by `readSettings`, the pack by
`parseContentPack`; files over their size limit are skipped.

### 14.2 Storage changes (ADR-016)
- Dexie `version(3)` adds `packFile: 'key'` with one row `{ key: 'pack', text }`: `replacePack` stores the pack's JSON
  in the same transaction as its items, so the device can upload it later (a pack imported before Phase 5 has no row:
  the sync status says to import it again on that device to send it).
- `ProgressRepository` gains `appendEvents(events)` (one transaction, a `bulkPut`), `getSettingsRecord()` and
  `saveSettings(settings, savedAt)`; the settings row keeps `savedAt` next to its value (0 when never saved or saved
  before Phase 5).
- `local` gains the row `{ key: 'sync', value: SyncState }`: connected or not, the stored access token and its expiry,
  the last sync time, and `pulled` (remote event file name → line count already merged).
- `ContentRepository` gains `getPackText()`.

### 14.3 Modules
```
src/sync/
  port.ts           SyncPort (list / download / create / update), RemoteFile, SyncAuthError, SyncRemoteError
  remoteFiles.ts    file names, month chunks, event lines and settings file encode/decode (pure)
  eventSchema.ts    zod schema of a ProgressEvent read from Drive
  driveAdapter.ts   SyncPort over the Drive REST API v3 with an injected fetch and access token
  engine.ts         runSync(deps): pull events, settings, pack; push own events, settings, pack → SyncReport
  controller.ts     SyncController: status, triggers, one sync at a time, tokens, revision counter
src/app/googleTokens.ts  TokenSource over Google Identity Services (script loaded on first use)
src/data/syncStateRepository.ts (+ Dexie and memory versions)
```
`src/sync` does not import Dexie or React; it gets repositories, a port, a clock and a token source injected. The UI
reaches sync only through `SyncController` in `AppServices`.

### 14.4 A sync run (ADR-016)
1. `list()` the appdata files.
2. **Pull events**: for each `events.*.jsonl` (other devices and this one) whose `count` differs from `pulled[name]`
   (or has no `count`), download, decode, `appendEvents`, then save `pulled[name]`. One file at a time, so an
   interrupted run resumes where it stopped.
3. **Settings**: the newest of the local record and every `settings.*.json`; a newer remote one is saved locally with
   its `savedAt`. If the local record is the newest and newer than this device's file, upload this device's file.
4. **Pack**: as in §14.1; a downloaded pack goes through `parseContentPack` and `replacePack`, like an import.
5. **Push events**: this device's events grouped by UTC month; each month whose local count is larger than the remote
   file's `count` is uploaded whole (create or update), and `pulled[name]` is set to that count.
6. Save `lastSyncedAt`. The report says whether local data changed (new events, settings or pack), so the controller
   bumps its revision and Home, Browse and Import read their data again. A running session keeps the data it started
   with.

### 14.5 Auth and the controller (ADR-017)
- Google Identity Services token client, scope `https://www.googleapis.com/auth/drive.appdata`, client id from
  `import.meta.env.VITE_GOOGLE_CLIENT_ID` (CI: the repository variable `VITE_GOOGLE_CLIENT_ID`; locally `.env.local`;
  decisions.md 2026-12-20). No client id → status `off`, and sync is hidden apart from one line in Settings.
- The access token (about 1 h) is kept in memory and in the `sync` row with its expiry, so a reload within the hour
  syncs without a tap. It is never put in a URL or a log. A 401 clears it.
- States: `off`, `disconnected` (with the reason a connect failed, or none), `needs-tap` (connected, no valid token:
  the browser blocks Google's popup without a tap), `syncing`, `ok` (with the last sync time and an optional note),
  `error` (message, last sync time). Settings loads Google's script when it shows "Connect Google Drive"
  (`prepareConnect`), so the tap opens the popup at once.
- Triggers: app start and the browser going back online (only with a valid token), the end of each session (after its
  writes settle), a saved import or settings, and "Sync now" (a tap, so it may open Google's popup). One run at a time;
  a trigger during a run queues one more run. A failure never blocks the app: whatever was not sent is found again by
  the next run (the push compares counts).
- "Disconnect" waits for a run in progress, clears the `sync` row and asks Google to revoke the token without waiting;
  a Google answer that arrives after it is dropped. Local data stays.
- An open Settings form is filled again when a sync changes local data, unless it has unsaved edits (R46).

### 14.6 Screens
- **Settings** gains a "Google Drive sync" section: the status, "Connect Google Drive" / "Sync now" / "Disconnect", and
  a one-line explanation of what is stored and where.
- **Home** shows one status line above the tiles when sync is configured: "Synced just now", "Syncing…", "Tap Sync
  now to sync your devices.", "Sync failed: …", each with "Sync now"; when disconnected, a link "Sync your devices with
  Google Drive" to Settings.

### 14.7 Security (ADR-017)
Scope limited to the app's own Drive folder; the token stays on the device; all remote data is validated with size
limits; requests go only to `https://www.googleapis.com` with an `Authorization` header. The built `index.html` gets a
Content-Security-Policy `<meta>` (build only, so the dev server keeps its inline HMR script): `default-src 'self'`,
scripts from `'self'` and `https://accounts.google.com/gsi/client`, connections to `'self'`,
`https://www.googleapis.com` and `https://accounts.google.com/gsi/`, frames from `https://accounts.google.com/gsi/`,
`object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. The published-app check (ADR-004) fails a build without it.
Phase close runs /security-review as well as /code-review.

### 14.8 Tests
- Unit: formats and schema (pure); the Drive adapter against a recorded fake `fetch` (URLs, headers, multipart bodies,
  paging, 401 and other errors); the engine with an in-memory Drive (`tests/support/memory-drive.ts`) and two memory
  devices that converge; the controller with a fake token source and fake timers; the screens with a fake controller.
- E2E (`tests/e2e/sync.spec.ts`, `pixel7` and `desktop`): Playwright routes stand in for Google
  (`https://accounts.google.com/gsi/client` returns a stub token client; `https://www.googleapis.com/**` an in-memory
  Drive shared by two browser contexts, the two devices). Learn on device A, Sync now, then device B shows the learned
  items, the pack and the settings. The production code is unchanged for the tests.
- Traceability: every Phase 5 rule (D3, R24, R46) is cited by a sync test title.

### 14.9 Ticket map
| Ticket | Title | Depends on |
|---|---|---|
| T-5-01 | Storage for sync: bulk events, settings with savedAt, pack text, sync state | — |
| T-5-02 | Remote file formats and the event schema | T-5-01 |
| T-5-03 | SyncPort, in-memory Drive and the Google Drive adapter | T-5-02 |
| T-5-04 | Sync engine: pull, merge and push events, settings and the pack | T-5-03 |
| T-5-05 | Google sign-in token source and the sync controller | T-5-04 |
| T-5-06 | Sync UI: Settings section, Home status line, triggers, wiring and CI variable | T-5-05 |
| T-5-07 | Phase 5 closure: Content-Security-Policy, two-device e2e sync, traceability | T-5-06 |

## 15. Phase 6 slice in detail: Reading (ADR-018, ADR-019)
Requirements: R8, R9, R38–R42, plus R2/R3/R51 for the Reading tile, R44 (readings never count for spacing), D3 (the new
events sync) and R24 (pictures only in the pack).

### 15.1 Content (ADR-018)
- Pack schema version 2 adds `readings: ReadingEntry[]` and `counts.readings`. Version 1 packs still import (no readings).
- `ReadingEntry { id: 'reading:<lesson>-<slug>', lesson, order, title, ref, instructions: ReadingNode[],
  body: ReadingNode[], blanks: ReadingBlank[], images: Record<file, dataUrl> }`.
- `ReadingNode` = text | ruby | br | blank | img | element (fixed tags; roles mapped from GSR classes). The app renders
  it with React elements only (`src/ui/reading/ReadingBody.tsx`). No `innerHTML`.
- `ReadingBlank { kind: 'auto' | 'self' | 'free', accepted: string[], hint?, furigana?, width? }`.
- Built by `tools/lib/pack/readings.ts` from the fork's 30 reading pages. The build report gives counts per page and
  kind, and the dropped buttons and icons. Pictures come from `resources/images/lesson-images/` as data URLs.
- Storage: Dexie v4 `readings: 'id, order'`, written by `replacePack` in the same transaction. `ContentRepository`
  gains `listReadings(): Promise<ReadingSummary[]>` (id, lesson, order, title, ref, counted blanks) and
  `getReading(id): Promise<ReadingEntry | null>`.

### 15.2 Progress (ADR-019)
- Events `readingUnlocked { readingIds }` and `readingAttempt { readingId, correct, counted }`, in the log and in the
  sync schema. No sessions: readings stay out of scores and spacing.
- `src/domain/reading.ts`: `readingStates`, `readingSummary` (known / total, last activity, next, done list).
- `src/domain/readingGrade.ts`: `gradeAuto`, `attemptResult` (R40, R41).

### 15.3 Screens and routes
- Home Reading tile (R42, R51), `#/reading/next`, `#/reading/redo`, `#/reading/:id`, Browse → Reading list.
- The reading screen: text fields at the blanks, "Check answers", ✓/✗ with accepted answers, self-marking for long
  and English answers, the result line. It writes the `readingAttempt` once the attempt is finished, then asks for a
  sync (as after a session).
- `useReadingData` loads the readings, the items and the events. It writes `readingUnlocked` for new unlocks and
  re-reads on the sync revision. The end of a Learning session records new unlocks too (`src/ui/reading/unlocks.ts`).

### 15.4 Tests
- Unit: the schema (tree limits, tags, roles, data URLs), the extractor on synthetic pages (tags, roles, blanks, kinds,
  pictures, failures), the domain (unlock, stays unlocked, known, next, done, grading), the screens (jsdom, fake timers
  not needed: untimed).
- e2e (`tests/e2e/reading.spec.ts`, pixel7 and desktop): the synthetic pack's reading unlocks after learning, is
  answered with typed and self-marked answers, shows its result, and appears in Redo; a locked reading shows what it
  needs.
- Traceability: every Phase 6 rule is cited by a test title (PHASE_6_RULES).

### 15.5 Ticket map
| Ticket | Scope | Depends on |
|---|---|---|
| T-6-01 | Pack schema v2 (readings, node tree, blanks, images), Dexie v4 `readings`, repository methods | — |
| T-6-02 | Reading extractor in the pack build (tree, blanks, kinds, pictures, report) | T-6-01 |
| T-6-03 | Domain: reading events, states, summary, grading; sync event schema | T-6-01 |
| T-6-04 | Reading screen (`#/reading/:id`): body, fields, check, self-marking, result, attempt | T-6-03 |
| T-6-05 | Reading tile, `#/reading/next`, `#/reading/redo`, Browse → Reading, unlock recording | T-6-04 |
| T-6-06 | e2e flows, traceability, the real pack build check | T-6-02, T-6-05 |

## 16. Phase 7 slice in detail: Grammar (ADR-020, ADR-021)
Requirements: R30 (amended 2026-12-20: options as authored), R52.4 (amended 2026-12-20: the point's name is the
section heading), with R7, R13–R18, R22, R24, R29, R39, R44, R47, R48, R50 and D3 touched. Scope: grammar plus an
accessibility and performance check (decisions.md "Phase 7: grammar options and scope").

### 16.1 Content (ADR-020)
- `src/domain/richText.ts`: `RichNode` (the ADR-018 tree, moved; tags + `ol`, `u`, `s`; roles + `emphasis`, `example`,
  `box`, `bold`). `src/content/schema.ts` keeps `ReadingNode` as an alias and one tree check for every tree.
- `GrammarItem` (category `lesson`, subtype `grammar`; `title`, `pointId?`, `ref`, `instruction`, `cues`, `images`),
  `GrammarCue { prompt, options, correct: number[] }` (one or more correct options), `GrammarPoint { id, lesson, title, ref, body }`.
- Pack schema version 3: `lessons` holds words and grammar; `grammarPoints` required from version 3; versions 1 and 2
  still import. Dexie version 5: `grammarPoints: 'id'`; `ContentRepository.getGrammarPoint(id)`;
  `PackInfo.grammarCount`.
- Extractor `tools/lib/pack/grammar.ts` (pages, index sections, cues, pictures, report). Expected: 214 items, 4 pages
  left out, 2,222 cues.

### 16.2 Engine (ADR-021)
- Format `grammar-cue`; face kind `rich`; `Question.instruction`, `Question.images`, `Question.cue`.
- `QuestionContext.lastCueOf`; `AnswerEvent.cue?`; `projectProgress` keeps `lastCue`; sync schema accepts `cue`.
- Word distractors skip grammar items (R50). Timer kind `grammar` in practice (R30.1).

### 16.3 Screens
- `src/ui/RichText.tsx` renders every rich tree (readings and grammar).
- Question view: instruction (in a bounded scroll box, ADR-021 §5), cue, options for grammar. Learn card for grammar (R52.4). Browse rows and item detail for
  grammar. Import preview and Home content line count grammar items.

### 16.4 Tests
- Unit: schema v3 (grammar items, points, links, options), the extractor on synthetic pages and a synthetic index, the
  engine (format, cue choice across sessions, timer, no grammar distractors), the projection (`lastCue`), the sync
  schema, the screens (jsdom).
- e2e (`tests/e2e/grammar.spec.ts`, pixel7 and desktop): a grammar item is learned with its card, then asked in a quiz
  with its instruction and authored options and a doubled timer; Browse shows it.
- Accessibility and performance check (T-7-06): every control on the main screens has an accessible name; one `h1`
  per screen; keyboard focus is visible; the real pack's import and first Home render are timed on the PC.
- Traceability: PHASE_7_RULES = R30, R52, each cited by a test title.

### 16.5 Ticket map
| Ticket | Scope | Depends on |
|---|---|---|
| T-7-01 | Rich text in the domain, `GrammarItem`, pack schema v3, Dexie v5, repository; words/grammar split everywhere | — |
| T-7-02 | Grammar extractor in the pack build (pages, index, cues, pictures, report) | T-7-01 |
| T-7-03 | Engine: grammar format, cue choice, `AnswerEvent.cue`, projection, sync schema, timer kind, distractors | T-7-01 |
| T-7-04 | UI: `RichText`, grammar questions, grammar Learn card, recorder writes the cue | T-7-03 |
| T-7-05 | Browse rows, item detail, import preview and Home counts for grammar | T-7-04 |
| T-7-06 | e2e grammar flows, PHASE_7_RULES, accessibility and performance check, real pack check | T-7-02, T-7-05 |

## 17. Phase 8 design: scores set by hand (2026-12-21)
Requirement: R53 (with R13, R3, R39, R44, D3 touched). ADR-022.
- Event `scoreSet { itemIds, score: 0..10 | null }` without a session; `projectProgress` replays it; the sync schema accepts
  it; the pull cursor's key carries the version of the event kinds, so an updated device reads every file once more.
- `src/ui/scores/`: `changeScores.ts` (events in one transaction, then new unlocks, then a sync), `scoreRows.ts` (texts and
  search, pure), `ScoresScreen.tsx` (`#/scores/:category`, linked from Settings).

| Ticket | Content | Depends on |
|---|---|---|
| T-8-01 | `scoreSet` event, projection, sync, `changeScores` | T-7-06 |
| T-8-02 | Scores page, Settings link, e2e and accessibility | T-8-01 |
