# ADR-001 — PWA stack and exact toolchain versions

Status: accepted (2026-12-18, Phase 1) · Requirements: D1, D2, D4, US-1.7.1

## Context
PLAN §2.1 fixes the baseline: one TypeScript codebase delivered as a PWA (Vite, React, vite-plugin-pwa), tested with Vitest
and Playwright, linted with ESLint, built on the user's Windows PC (Node 26.7, npm 11.19) and on GitHub's ubuntu runners.
Phase 0 installed `typescript@7.1.2`. TypeScript 7 is the native (Go) compiler. Its npm package no longer exposes the classic
compiler API (`"."` exports only `lib/version.cjs`; the API is under `typescript/sync` and `typescript/async`).
`typescript-eslint@8.76.0`, the current release, declares `peerDependencies.typescript: ">=4.8.4 <6.1.0"`, because typed
linting needs the classic API.

A spike in a scratch directory (2026-12-18) installed the set below without peer conflicts. It confirmed that
`tsc -b` (TS 6.0.3) type-checks a solution of five projects, including the unchanged Phase 0 `tools/` code. It also
confirmed that ESLint with `projectService` lints all of them with type information, that `vite build` with `base:
'/flashcardo/'` and vite-plugin-pwa produces `sw.js` + `manifest.webmanifest` under `/flashcardo/`, and that Playwright
1.66.1 drives the service-worker update flow end to end.

## Decision
1. **Pin TypeScript 6.0.3** (latest 6.x) for everything: app, tests, tools and lint. Uninstall 7.1.2. One compiler for
   the whole repo.
2. Use exactly these versions (`npm install --save-exact`; lockfile committed):

| Package | Version | Role |
|---|---|---|
| typescript | 6.0.3 | type checking (`tsc -b`) |
| vite | 8.4.4 | dev server and build (Rolldown/Oxc inside; no esbuild needed) |
| @vitejs/plugin-react | 6.3.1 | JSX transform, fast refresh |
| react, react-dom | 19.3.1 | UI |
| @types/react, @types/react-dom | 19.3.4, 19.3.0 | types |
| vite-plugin-pwa | 2.0.0 | manifest, Workbox `generateSW`, `virtual:pwa-register/react` |
| workbox-window | 7.4.1 | client side of the update flow (peer of vite-plugin-pwa) |
| vitest, @vitest/coverage-v8 | 5.1.2 | unit tests and coverage |
| jsdom | 31.3.0 | DOM for component tests |
| @testing-library/react, @testing-library/dom | 16.3.3, 10.4.2 | component tests |
| @playwright/test | 1.66.1 | e2e (Chromium 161.0.8219.4, revision 1260) |
| eslint, @eslint/js | 10.17.0, 10.0.1 | lint (flat config, `defineConfig`) |
| typescript-eslint | 8.76.0 | TS parser + rules (`recommendedTypeChecked`) |
| eslint-plugin-react-hooks | 7.1.1 | `configs.flat.recommended` |
| globals | 17.15.0 | browser/node globals |
| prettier | 3.10.3 | formatting |
| yaml | 2.9.1 | parse the workflow file in a test |
| tsx | 4.23.16 (installed) | run Node tools |
| @types/node | 26.6.12 (installed) | Node types |

   `react` and `react-dom` are `dependencies`. Everything else is a `devDependency`. The existing tool packages (sql.js,
   fflate, fzstd, kuromoji, @types/kuromoji, @types/sql.js) are re-pinned to their installed exact versions.
3. Node: `.nvmrc` = `26`. `engines.node` = `^22.22.2 || ^24.15.0 || >=26.0.0` (the strictest peer range, from jsdom 31).
4. npm 11 install scripts: approve none. esbuild's `postinstall` (pulled in by tsx) stays blocked. tsx works because the
   platform binary arrives as an optional dependency. npm prints a warning on `npm ci`. That warning is expected.

## Alternatives
- **Keep TS 7.1.2 and drop typed linting** (plain ESLint without type info, or a non-TS-API linter such as oxlint). Rejected:
  it loses the type-aware rules (`no-floating-promises`, `no-misused-promises`, `no-unsafe-*`) that catch the async mistakes
  the update flow and the sync code are prone to.
- **TS 7 for `tsc`, TS 6 under an npm alias for ESLint.** Rejected: two compilers can disagree, and the second one adds
  installation and editor complexity.
- **Webpack/CRA, Next.js**: no advantage for a static PWA. Vite is the PLAN baseline.

## Consequences
- Revisit when typescript-eslint supports TypeScript 7 (its peer range includes `7.x`). Moving to 7 then needs a new ADR
  and a one-line version change.
- TS 6 defaults differ from 5.x (`types` defaults to `[]`, side-effect imports are checked). Every tsconfig therefore lists
  its `types` explicitly, and CSS side-effect imports resolve through `vite/client` types.
- Vite 8 uses Rolldown: plugins written for Rollup work. The PWA plugin was checked in the spike.
