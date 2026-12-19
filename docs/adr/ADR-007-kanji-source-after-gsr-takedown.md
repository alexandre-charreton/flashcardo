# ADR-007 — Kanji data sources: GSR fork for the curriculum and the meanings, KANJIDIC2 as fallback

Status: accepted (2026-12-19, Phase 2) · **revised 2026-12-19** after the user's decision "GSR source after the English
GSR takedown" (`docs/po/decisions.md`) · Requirements: R26, R27, D5 (relaxed)

## Revision note
The first version of this ADR took **every** meaning from KANJIDIC2 and never read the fork's meanings, so that no French
could be shown (D5 as it stood). The user then decided that every GSR text comes from the French fork as is, English or
French (D5 relaxed for GSR content, R26 rewritten). Decision 2 below replaces the KANJIDIC2-for-all rule; the old decision
"the fork's meanings are never read" and the built-in `々` fallback are removed.

## Context
R26 (as revised 2026-12-19): the Kanjis items are the 317 kanji of Genki's curriculum (L3–L23) with Genki order and the
readings Genki teaches. Meanings are taken **as is from the GSR French fork's kanji meaning pages** (French for L3–L12,
English for L13–L23); a kanji with no meaning there gets its meaning from a public English kanji dictionary.

Facts (2026-12-19):
- The English GSR clone (`content-src/gsr-en/`, SethClydesdale/genki-study-resources, current HEAD) **no longer contains
  any exercise page**: all 926 `lessons-3rd/**` pages show "This Page Has Been Removed … at the request of The Japan
  Times", and its grammar index is removed too. Its `resources/javascript/jisho.js` is intact and identical to the fork's
  (2,674 entries, 0 differences). It is not read by the build.
- The French fork (`content-src/gsr/`) has, for each lesson L3–L23, one kanji **readings** page (`literacy-1`,
  `format: 'kanji'`, `readings: true`) and one kanji **meanings** page (`literacy-2`, `format: 'kanji'`,
  `meanings: true`) whose quizlet has **the same key set** (the same kanji, in the same order). 21 + 21 pages, 317 kanji.
- One more `meanings: true` page exists: L12 `literacy-9`, a 9-key subset whose values are "reading；meaning" (full-width
  `；`). It is a different exercise, not a meanings page.
- The 317 meaning values (probe, counts only): all non-empty strings, no kana, no HTML. The only separator is the ASCII
  `;` (79 values, in French and English lessons alike; 238 values have 1 part, 78 have 2, 1 has 3, none has more). No `,`
  `、` `/` `；` in any value. One value contains parentheses (kept as is). The PO checked the 172 L13–L23 values: all
  English (upstream Genki-style wording). L3–L12 are French.

## Decision
1. **Curriculum, order and readings**: from the fork's per-lesson kanji readings pages (`format: 'kanji'`,
   `readings: true`), L3–L23. The value shape is `"on1、on2|kun1、kun2"`, in hiragana, with kun'yomi as stems (R27). 9
   kanji have no on'yomi and 71 have no kun'yomi. One entry (L12, the iteration mark `々`) has a readings value with no
   kana at all. It becomes a Kanjis item with **no readings**, so it never gets the kanji → reading format (noted for
   Phase 3). The build fails if the total is not 317 or a reading contains anything other than hiragana (and `ー`).
2. **Meanings**, precedence for each kanji:
   1. **override** — `content-src/overrides/kanji-meanings.json` (optional, private) maps `"<kanji>": ["meaning", …]`
      (1–3 items);
   2. **fork** — the lesson's meanings page = the page with `format: 'kanji'` and `meanings: true` whose quizlet key set
      **equals** that lesson's readings-page key set. Exactly one such page per lesson L3–L23, else the build fails
      (zero or two pages means the fork's structure changed). Other `meanings: true` pages are ignored. The value is
      split on `;`, each part trimmed, empty parts dropped, the first 3 kept. The text is kept **as is**, English or
      French: no language check, no translation (D5 relaxed). A value containing kana or an HTML tag fails the build with
      the kanji named (it would mean a wrong page was picked). A value with no part left (blank) counts as "no meaning in
      the fork";
   3. **KANJIDIC2** (EDRDG, CC BY-SA 4.0), a public English kanji dictionary: the `<meaning>` elements **without** an
      `m_lang` attribute (English only), in file order, at most **3**, trimmed;
   4. none of these → the build fails (`no meaning for kanji <k>`).
   There is no built-in fallback meaning (the fork has a meaning for `々`). On the real sources all 317 kanji take the
   fork's meanings unless overridden; KANJIDIC2 is expected to supply 0.
3. **KANJIDIC2 stays downloaded** (`content-src/kanjidic/kanjidic2.xml.gz`, about 1.5 MB, downloaded once from
   `https://www.edrdg.org/kanjidic/kanjidic2.xml.gz` by T-2-05; private, git-ignored). It serves the meaning fallback
   above and gives on/kun readings used **only** to split furigana (ADR-010), never shown as Genki readings.
4. The build report counts `kanjiMeaningsFromOverride`, `kanjiMeaningsFromFork` and `kanjiMeaningsFromKanjidic`
   (they add up to 317). Nothing is recovered from the git history of the English repository: removed pages stay
   removed.
5. Credit: the README states that the private pack is built with text from the GSR French fork and KANJIDIC2 data
   (EDRDG, CC BY-SA 4.0), both used only on the user's PC.

## Alternatives
- **KANJIDIC2 meanings for every kanji** (the first version of this ADR): no French, but dictionary glosses instead of
  Genki's wording, and against the user's decision. Superseded.
- **Fork meanings filtered by an English-language check**: the user explicitly wants no language check. Rejected.
- **Pick the meanings page by slug (`literacy-2`)**: works today, but a key-set match also rejects pages like L12
  `literacy-9` by content, not by name. Rejected in favour of the key-set match.
- **Recover the removed English pages from the upstream git history**: the publisher asked for their removal. Rejected.
- **Hand-written meanings for 317 kanji**: possible later through the overrides file. Not the default.

## Consequences
- Meanings use Genki's own wording, as the fork gives it: **French for L3–L12, English for L13–L23**. The app shows
  English and French mixed for kanji meanings; the user accepts this (D5 relaxed). The app's own interface stays in
  English. The user can adjust any kanji in the overrides file and rebuild.
- Phase 3 (kanji → meaning and meaning → kanji questions, R33/R50 distractors) works on these strings as they are; a
  French prompt may get French and English distractors mixed. That follows from the user's decision and needs no rule.
- The same takedown affects R30.2, R52.4 (grammar, Phase 7) and R38 (reading pages, Phase 6): by the same decision they
  are taken from the fork as is (`docs/architecture.md` §8, §11).
