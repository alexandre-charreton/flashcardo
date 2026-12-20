# ADR-018 — Reading content in the pack: a safe node tree, blanks and pictures (pack schema v2)

Status: accepted (2026-12-20, Phase 6) · Requirements: R8, R9, R24, R38, R40, R41

## Context
R38: the Reading items are the 30 GSR reading pages of lessons 1–23 (the French fork, ADR-007). Each reading shows the
passage (Japanese, with the source's furigana and section instructions), the passage glossary, the English questions
and the pictures. The pictures come only from the private content pack (R24).

Facts from a probe of the fork's 30 reading pages (2026-12-20, counts only; `docs/discovery/gsr-report.md` §6):
- Each page is one `Genki.generateQuiz({ type: 'fill', info, quizlet })` call. `info` is a string (the instructions),
  and `quizlet` is one HTML string holding the passage(s), the glossary (`vocab-key`), the problems (`problem`) and
  inline `{…}` blanks (syntax: report §4). All 30 evaluate.
- Tags used: `br`, `ruby`/`rt`, `div`, `p`, `span`, `i`, `strong`, `b`, `em`, `small`, `h2`–`h4`, `ul`/`li`,
  `table`/`tr`/`td` (one table), `hr`, plus 3 `button`s (font-size controls, `onclick`) and 21 `i.fa` icons
  (private-use characters). About 30 classes carry the layout (`text-passage`, `vertical-text` on 9 pages,
  `vocab-key`, `problem`, `columns-2`, `sectionDesc3rd`, `center`, …). Inline `style` is decoration.
- 6 `{!IMG|file|alt}` directives, all bare file names under `resources/images/lesson-images/`, 277 KB in total, PNG.
- 230 blanks: 160 graded automatically, 67 self-marked and 3 ungraded (R41). Most have alternates, and `getAlts` is
  expanded when the page is evaluated.

The app must show this markup without ever putting HTML into the page. The pack is the user's own, but it is not code,
and the CSP (ADR-017 §5) is the only other guard.

## Decision
1. **Pack schema version 2** (`src/content/schema.ts`): `schemaVersion` is 1 or 2. Version 2 adds `readings:
   ReadingEntry[]` (required) and `counts.readings`. A version 1 pack still imports, with no readings. `packIdInput`
   covers the readings, so a rebuilt pack gets a new id. The build writes version 2.
2. **A safe node tree instead of HTML.** The build converts `info` and `quizlet` into `ReadingNode[]`:
   - a string (text, entities decoded);
   - `{ t: 'ruby', base, rt }`; `{ t: 'br' }`; `{ t: 'blank', n }` (n = index into `blanks`);
     `{ t: 'img', file, alt }` (`file` = key into the reading's `images`);
   - `{ t: tag, c: ReadingNode[], roles?: Role[], span?: number }` with `tag` from a fixed list (`div`, `p`, `span`,
     `h`, `b`, `i`, `small`, `ul`, `li`, `table`, `tr`, `td`, `hr`). `strong` becomes `b`, `em` becomes `i`, and `h2`–`h4`
     become `h`. `span` is only the `td` colspan.
   - `roles` come from a fixed map of GSR classes to presentation roles: `passage` (`text-passage`), `vertical`
     (`vertical-text`), `glossary` (`vocab-key`), `problem` (`problem`, `inner-problem`, `inline-problem`), `section`
     (`sectionDesc3rd`, `section-desc`), `number` (`sectionNumber3rd`, `bubble-number`), `columns` (`columns-2`),
     `center` (`center`), `right` (inline `text-align:right`), `label` (`big-label`, `label`). Other classes and every
     `style`, `id` and event attribute are dropped.
   - `button` and `i.fa` elements are dropped with their content, and the build report counts them. A tag that is not
     on the list fails the build and names the page, so nothing is silently lost.
   The app renders the tree with React elements from a fixed tag map (`src/ui/reading/ReadingBody.tsx`); every string
   is a text node. The zod schema checks the tree at import: tags and roles from the lists, at most 16 levels, at most
   20,000 nodes and 200,000 characters per reading.
3. **Blanks** (`ReadingBlank`): `{ kind, accepted, hint?, furigana?, width? }`, parsed by the build with GSR's syntax:
   the flag `answer` makes every earlier segment accepted; otherwise segment 1 is the answer, segment 2 a hint shown
   next to the field, or furigana with the flag `furigana`; `%(x/y)` groups are expanded, all of them. `kind`
   follows R41, from the first accepted form:
   - `auto`: one letter a–d (or O/X), a number, or Japanese of at most 15 characters;
   - `self`: Japanese of 16 characters or more, or English;
   - `free`: no expected answer (ungraded).
   The build report prints the counts per kind. For the fork on 2026-12-20 the expected counts are 160 / 67 / 3.
4. **Pictures**: each `{!IMG}` file is read from the fork's `resources/images/lesson-images/` and stored in the
   reading's `images` as a `data:image/png|jpeg|gif;base64,…` URL (the CSP allows `img-src data:`). At most 2 MiB per
   picture. A missing file fails the build.
5. **Identity and order**: `id` = `reading:<lesson>-<slug>` (e.g. `reading:3-literacy-10`), stable across rebuilds.
   `order` = 0-based Genki order (lesson, then the page's number in the lesson). `title` = the page title as the fork
   gives it, without the leading "Reading Exercise:" prefix (in English or French spelling). `ref` = the book page and
   problem from the page's `keywords` meta, as given.
6. **Storage**: Dexie version 4 adds a `readings` table (`id, order`). `replacePack` writes it in the same transaction
   as the items. `ContentRepository` gains `listReadings()` (summaries, no tree) and `getReading(id)`.

## Alternatives
- **Store the HTML and sanitize it at render time** (DOMPurify or our own sanitizer, then `innerHTML`): this needs a new
  dependency or a hand-written HTML sanitizer in the app, and a single mistake there is an XSS. Rejected: converting at
  build time on the PC, then rendering only known React elements, is safe by construction.
- **Keep only passage, glossary and questions as separate plain texts**: loses ruby, vertical text, tables and the place
  of each blank inside its sentence. Rejected.
- **Pictures as separate files next to the pack**: the import and sync then handle several files. Rejected: 277 KB fits
  in the JSON.

## Consequences
- The extractor (`tools/lib/pack/readings.ts`) is the only code that reads reading HTML, and only on the PC. Tests use
  synthetic pages.
- A new GSR tag or class shows up as a build failure (tag) or as an unstyled block (class), never as raw HTML.
- An old app version that receives a version 2 pack through sync rejects it (`rejected`) until it is updated.
