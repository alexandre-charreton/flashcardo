# ADR-004 — CI/CD to GitHub Pages and the content guard

Status: accepted (2026-12-18, Phase 1) · Requirements: D4, R24, US-1.4.1, US-1.6.1–3, US-1.6.5, US-1.7.1–4

## Context
Decisions Q-20 … Q-23: public repository `flashcardo`, GitHub Pages with source "GitHub Actions", app at
`https://<user>.github.io/flashcardo/`, push to `main` after each accepted ticket. The repository is public, so copyrighted
content must never be committed or published (R24), and a push that tries must fail before anything is deployed. `gh` is
not installed; nothing may depend on it.

## Decision
### Workflow `.github/workflows/ci.yml`
- Triggers: `push` on all branches (`branches: ['**']`), `workflow_dispatch`. Top-level `permissions: contents: read`.
- Job **`check`** (`ubuntu-24.04`, 20 min timeout, `concurrency: check-${{ github.ref }}`, cancel in progress):
  1. `actions/checkout@v7` with `fetch-depth: 0` (the guard reads the full history);
  2. `actions/setup-node@v7` with `node-version-file: .nvmrc`, `cache: npm`;
  3. `npm ci`;
  4. `npm run guard` (fails fast, before the browser download);
  5. `npx playwright install --with-deps --only-shell chromium`;
  6. `npm run check`;
  7. `npm run build` with `FLASHCARDO_COMMIT: ${{ github.sha }}` (the build runs the published-app check);
  8. only on push to `main`: `actions/upload-pages-artifact@v5` with `path: dist`;
  9. on failure: `actions/upload-artifact@v7` with `playwright-report/` (7 days).
- Job **`deploy`** (`needs: check`, `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`, `ubuntu-24.04`,
  `permissions: pages: write, id-token: write`, `environment: github-pages` with the page URL, `concurrency: pages` without
  cancelling):
  1. `actions/deploy-pages@v5` (id `deployment`);
  2. `actions/checkout@v7` + `actions/setup-node@v7`;
  3. `node tools/wait-for-deploy.ts "<page_url>" "${{ github.sha }}" "${{ github.event.repository.pushed_at }}"`. It polls
     `<page_url>version.json` every 15 s (`cache: 'no-store'` plus a cache-busting query) until `commit` equals the pushed
     SHA's first 7 characters, logs the seconds since the push, and exits 1 if 15 minutes after the push have passed
     (US-1.4.1 evidence). It runs with Node's built-in type stripping, so it has no imports except `node:` modules.
- Pages source must be "GitHub Actions" (user setup, Q-22). The `github-pages` environment only accepts the default branch.

### Repository guard (`npm run guard`, first step of `npm run check`)
- `tools/check-content-guard.ts [--repo <dir>]` → `runGuard(dir)` in `tools/lib/guard.ts`.
- Paths checked: `git ls-files -z` (index, which includes force-added files) ∪ `git log --format= --name-only -z -m HEAD`
  (every path ever committed on the current history, so a file added and later deleted still fails). Paths compared
  case-insensitively, `/` separators.
- **The history scan does not depend on the user's git config** (added 2026-12-18 after the PO note in
  `docs/reviews/R-T-1-02.md`; implemented in T-1-05). Settings such as `log.showRoot=false`, `diff.renames` or
  `diff.relative` could hide the root commit's files or a rename source, or make paths relative. The guard therefore
  passes explicit options:
  `git -c core.quotepath=false -c log.showRoot=true log --root --no-renames --no-relative --format= --name-only -z -m HEAD`.
  With `--root`, the root commit is listed as a full creation event. With `--no-renames`, a rename lists both the old
  and the new path. Decision: fix rather than document, because the guard is a copyright safeguard on the PC as well as in
  CI, and the fix is one line.
- Rules (rule id → condition):
  - `content-src`: the path is `content-src` or starts with `content-src/`;
  - `content-pack`: the basename matches `/^content-pack.*\.json$/i`;
  - `anki-deck`: the extension is one of `.apkg .colpkg .anki2 .anki21 .anki21b`;
  - `deck-media`: the extension is one of `.mp3 .ogg .wav .m4a .webm .webp .jpg .jpeg .gif`, or it is `.png` outside
    `public/` and `tests/e2e/__screenshots__/`;
  - `fixture-undeclared`: a file under `tests/fixtures/` (other than `MANIFEST.json`, `README.md`) is not listed in
    `tests/fixtures/MANIFEST.json`;
  - `fixture-generator-missing`: a listed fixture's `generator` path is not a tracked file.
- Output: one line per violation `<rule>: <path> — <message>` on stderr, exit 1. Clean: `Content guard: OK (<n> paths
  checked)`, exit 0.

### Published-app check (`tools/check-dist.ts <dir>`, part of `npm run build` and `build:e2e`)
- `checkDist(files)` in `tools/lib/dist-check.ts`. Rules: extension in `.html .js .css .webmanifest .png .svg .json`; `.json`
  only `version.json`; repository-guard path rules apply; each file ≤ 1 MiB (1,048,576 B); total ≤ 3 MiB (3,145,728 B);
  over all text files (`.html .js .css .webmanifest .json .svg`) at most **50** CJK ideographs
  (U+3400–4DBF, U+4E00–9FFF, U+F900–FAFF) and **1,500** kana (U+3040–30FF). The Phase 1 build has 0 and 0 (spike).
- Budgets change only through a new ADR (expected in Phase 2 for the kana table).

## Alternatives
- **Guard only the diff of the push** (`before..after`): misses history that arrives in other ways, and the first push has no
  `before`. Checking the full history is cheap for this repository. Rejected.
- **Pre-commit hook only**: can be bypassed, and does not run on GitHub. Kept out. The CI guard is authoritative (a hook can
  be added later).
- **`peaceiris/actions-gh-pages` (gh-pages branch)**: Pages source "GitHub Actions" was decided (Q-20). Rejected.
- **Deploying from a separate workflow triggered by `workflow_run`**: more moving parts. A `needs:` dependency in one
  workflow is enough.

## Consequences
- A push that adds a forbidden file is red on the repository page, nothing is uploaded, and the site and devices stay on
  the previous version (US-1.6.2, US-1.7.3).
- If a forbidden file ever reaches the history, the guard stays red until the history is rewritten. Fixing it is a manual,
  user-approved operation (force push is blocked for agents).
- The deploy timing is measured but cannot be guaranteed (design review note 1).
