# Flashcardo

Flashcardo is a personal Japanese learning app with spaced repetition. You learn a few new kana, kanji, words or
grammar points at a time, and older items come back in reviews and timed quizzes to keep them in memory. It is a
progressive web app: it installs on a PC and on an Android phone from one web address and works offline.

**App:** https://alexandre-charreton.github.io/flashcardo/

This repository contains code only. Personal content is built locally and never committed (see
[docs/adr/ADR-004](docs/adr/ADR-004-ci-cd-pages-and-content-guard.md)). Every push runs the content guard and the
quality gate on GitHub Actions; a green push to `main` is deployed to GitHub Pages.

## Development

Requires Node.js (version in `.nvmrc`).

```sh
npm ci                           # install the pinned dependencies
npx playwright install chromium  # browser for the end-to-end tests (once)
npm run dev                      # dev server at http://localhost:5173/flashcardo/
npm run check                    # content guard, lint, type checks, unit and end-to-end tests
npm run build                    # production build in dist/, with the published-app check
```

## Documentation

See [`docs/`](docs/): requirements, architecture, architecture decision records (`docs/adr/`), tickets
(`docs/tasks/`) and reviews (`docs/reviews/`).
