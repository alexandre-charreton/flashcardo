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

## Your content pack

The app's kanji and Lessons items come from a content pack that you build on your PC from your own copies of the
sources. Nothing from these sources is in this repository, and the pack is never committed.

1. Put the sources in `content-src/` (git-ignored):
   - `content-src/decks/`: the Genki vocabulary deck, as one `.apkg` file;
   - `content-src/gsr/`: a copy of the French fork of Genki Study Resources.
2. Download KANJIDIC2 once: `npm run fetch-kanjidic` (saved in `content-src/kanjidic/`).
3. Build the pack: `npm run build-content-pack`. It writes `content-src/build/content-pack.json` and a build report
   (`build-report.md`) next to it, and prints the counts.
4. Open the app, go to **Import**, choose `content-pack.json`, check the summary and tap **Import**. The pack is stored
   in the browser on that device only. On the phone, copy the file to the phone first and import it there (until sync
   arrives in a later version).

Kanji meanings come from the French fork as they are: French for lessons 3–12 and English for lessons 13–23. To replace
a meaning, add it to `content-src/overrides/kanji-meanings.json`. When a word's furigana can't be split per kanji,
`content-src/overrides/furigana.json` can give the split.

## Credits

- [Genki Study Resources](https://github.com/SethClydesdale/genki-study-resources) by Seth Clydesdale, and its French
  fork ([brice.github.io/genki-study-resources-fr](https://brice.github.io/genki-study-resources-fr/)). Their text is used
  only in the private content pack built on your PC.
- [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) by the Electronic Dictionary Research and
  Development Group, under the [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
  licence. It is used only in that private pack, as a fallback for kanji meanings and to split furigana.

This repository contains no Genki Study Resources text and no KANJIDIC2 data.

## Documentation

See [`docs/`](docs/): requirements, architecture, architecture decision records (`docs/adr/`), tickets
(`docs/tasks/`) and reviews (`docs/reviews/`).
