# ADR-020 — Grammar content in the pack: grammar items, grammar points and shared rich text (pack schema v3)

Status: accepted (2026-12-20, Phase 7) · Requirements: R7, R24, R29, R30, R52.4

## Context
R30: each GSR grammar exercise page with a multiple-choice variant is one Lessons item of subtype "grammar". Its
question is the page's instruction, then one of the page's cues with that cue's hand-written options (decisions.md
2026-12-20: as authored, usually 4, from 2 to 6). R52.4: its Learn card shows the grammar point's name (the heading of
the linked grammar-index section, decided 2026-12-20), GSR's explanation of that point, the instruction, 2 worked
examples and the lesson. Everything comes from the GSR French fork as is (R30.2), only through the private pack (R24).

Facts from a probe of the fork (2026-12-20, counts only):
- 218 grammar pages (`lessons-3rd/lesson-<n>/grammar-<m>`); 214 have a `multi` variant: 210 are
  `format: 'practice', type: ['multi', 'fill']` (quizlet `[multi[], fillString]`) and 4 are `type: 'multi'`. 4 pages
  have no `multi` variant (typed or drag only): they are left out and named in the build report (R30).
- 2,222 cues `{ question: html, answers: ['A<correct>', …] }` (a correct option is prefixed `A`; no option starts
  with `!` in grammar; 2,056 cues mark 1 option, 149 mark 2 and 17 mark 3: real alternatives, all right in GSR), plus 3 read-only `{ text }` blocks (skipped). Options per cue: 4 for 2,046, 3 for 112, 2 for 36,
  6 for 18, 5 for 10. Cues per page: 4 to 34.
- `info` is a string (185 pages) or one string per variant (33); the multi variant's string is the instruction. It is
  HTML with tables (26 pages), ruby, lists, `<small>`, and `{!GRI|label|l<n>-p<nn>}` links into the grammar index (one
  link on 196 pages, several on 6, none on 12). Link labels are sentence fragments ("Click here", "combine them using
  te-forms"), hence the decision to name a point by its section heading.
- Cue questions hold ruby, `br`, `strong`, `em`, `u`, `span`, `div`, `small`, Font Awesome icons and 42 `{!IMG}` pictures;
  options hold ruby, `br` and icons.
- The grammar index (`lessons-3rd/appendix/grammar-index/index.html`, 1.3 MB) has 198 sections
  `<h3 id="l<n>-p<nn>" class="workbook-title">n. NAME <span class="page-data">Genki I: p.41-42</span></h3>` followed by
  the explanation up to the next `h3`/`h2`: tables, lists, ruby (4,845), `strong`/`em`, links, `ol`, `strike`, 24
  buttons and 249 icons. No picture, audio or script inside a section. A section is 2–19 KB of HTML (median 5 KB).

## Decision
1. **Rich text moves to the domain**: the node type of ADR-018 becomes `RichNode` in `src/domain/richText.ts` (pure
   types and the tag and role lists). `src/content/schema.ts` keeps `ReadingNode` as an alias and validates every tree
   with the same iterative walk (depth ≤ 16, ≤ 20,000 nodes, ≤ 200,000 characters per tree). Added tags: `ol`, `u`,
   `s`. The extractor maps `strong` → `b`, `em` → `i`, `strike` → `s`, `a` → `span` (its text is kept, the link is
   not). Added roles (from GSR classes): `emphasis` (`main-color`), `example` (`example`), `box` (`box-color`),
   `bold` (`t-bold`). Unknown classes are ignored, as in ADR-018. The UI renders every tree with one component,
   `src/ui/RichText.tsx` (the reading body of Phase 6, moved), React elements only.
2. **Grammar items** (`src/domain/items.ts`): `GrammarItem { id: 'lesson:gr:<lesson>-<slug>', category: 'lesson',
   subtype: 'grammar', lesson, order, title, pointId?, ref, instruction: RichNode[], cues: GrammarCue[],
   images: Record<file, dataUrl> }` with `GrammarCue { prompt: RichNode[], options: RichNode[][], correct: number[] }`.
   Options are kept in source order with the indexes of the correct ones (one or more, and at least one wrong option;
   decisions.md "Grammar cues with several correct options"); the app shuffles them. `title` follows R52.4.1;
   `pointId` is the first linked section (R52.4.2); `ref` is the page's `keywords` book pages and problems with
   their part letters ("page 46, problem I-A", "pages 47–48, problem II-A"; T-7-06). The `Item`
   union gains `GrammarItem`; the word item type keeps its name `LessonItem` (subtypes vocab and expression).
3. **Grammar points**: `GrammarPoint { id: 'l<n>-p<nn>', lesson, title, ref, body: RichNode[] }`, one per section that is
   a grammar item's `pointId` (its first link), stored once: 125 sections for the 202 linked pages of the fork on
   2026-12-20 (a second link of a page is shown as text only and not stored).
4. **Pack schema version 3**: `lessons` holds word items and grammar items; `grammarPoints` is required in version 3
   and refused before; `readings` stays required from version 2. Versions 1 and 2 still import. A grammar item's
   `pointId` must name a point of the pack. `counts` gains `grammarItems` and `grammarPoints`. `packIdInput` adds
   `grammarPoints` only when present, so older pack ids do not change.
5. **Extraction** (`tools/lib/pack/grammar.ts`, on the PC only): pages in GSR order per lesson; the instruction is the
   multi variant's `info` (a `Genki.lang` placeholder gives none: the page is named in the report, R30.2); a
   `{!GRI|label|id}` becomes its label as plain text, and the first id is `pointId`; a `{!IMG}` becomes a picture node
   whose file is read as in ADR-018; buttons and icons are dropped and counted. `htmlToNodes` gains an options object
   `{ blanks: ReadingBlank[] | null, pictures: boolean }`, so grammar cues get pictures without blanks. Markup inside
   a `<ruby>` (`span`, `u`, `strong`, a nested ruby: 95 cases in the grammar pages and index) is not kept, and its
   closing tags no longer close an outer element; a nested ruby joins its base and reading to the outer one. A cue whose
   options have no `A`-prefixed option, or only `A`-prefixed ones, fails the build and names the page; a leading `!`
   is dropped as in genki.js (a wrong option that starts with "A"). The point's `title` is the
   `h3` text without its leading number and its `page-data` span; its `ref` is the `page-data` text.
6. **Order and identity**: grammar items come after all words of their lesson, in GSR page order (R30); `order` runs
   over the whole Lessons category without gaps. Ids are stable across rebuilds.
7. **Storage**: grammar items go into the `items` table like every Lessons item. Dexie version 5 adds
   `grammarPoints: 'id'`, written by `replacePack` in the same transaction. `ContentRepository` gains
   `getGrammarPoint(id)`. `PackInfo` gains `grammarCount` (optional in stored rows from older versions).
8. **Report**: grammar items per lesson, pages left out (no multi variant), pages without instruction, pages without a
   link, cues, options per cue, skipped text blocks, points, dropped buttons and icons, pictures. Expected counts for
   the fork on 2026-12-20: 214 items, 4 left out, 2,222 cues.

## Alternatives
- **One item per cue** (2,222 items): R30 says one item per page. Rejected.
- **Keep the explanation inside each item**: about 200 items would carry about 130 explanations, many repeated.
  Rejected: points are stored once.
- **Store grammar items in their own table and category**: R7 and R30 make grammar part of Lessons (one tile, one
  order, the R39 unlock counts them). Rejected.

## Consequences
- Every `item.category === 'lesson'` branch must now tell words from grammar; the compiler finds each place because the
  word fields (`written`, `furigana`, `meanings`, …) are not on `GrammarItem`.
- Word distractors never come from grammar items (R50: same subtype).
- An app older than this version rejects a version 3 pack received through sync until it is updated.
- The pack grows by about 1.5 MB of JSON (grammar items and points).
