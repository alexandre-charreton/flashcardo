# ADR-007 — Kanji data sources: GSR fork for the curriculum, KANJIDIC2 for English meanings

Status: accepted (2026-12-19, Phase 2) · Requirements: R26, R27, D5

## Context
R26: the Kanjis items are the 317 kanji of Genki's curriculum (L3–L23) with Genki order and the readings Genki teaches.
Their English meanings come "from the original English GSR kanji pages", and "a kanji without an English meaning there
gets its meaning from a public English kanji dictionary". No French may be shown (D5).

Fact found on 2026-12-19 while designing Phase 2: the English GSR clone (`content-src/gsr-en/`,
SethClydesdale/genki-study-resources, current HEAD) **no longer contains any exercise page**. All 926 `lessons-3rd/**`
pages show "This Page Has Been Removed … at the request of The Japan Times", and its grammar index is removed too. Its
`resources/javascript/jisho.js` is intact and identical to the fork's (2,674 entries, 0 differences). The French fork
(`content-src/gsr/`) still has the kanji pages, with readings in hiragana. Its meanings are French for L3–L12, and English
or mixed for L13–L23.

## Decision
1. **Curriculum, order and readings**: from the fork's per-lesson kanji pages (`format: 'kanji'`, `readings: true`),
   L3–L23. The value shape is `"on1、on2|kun1、kun2"`, in hiragana, with kun'yomi as stems (R27). 9 kanji have no
   on'yomi and 71 have no kun'yomi. One entry (L12, the iteration mark `々`) has a value with no kana at all (an English
   word). It becomes a Kanjis item with **no readings**, so it never gets the kanji → reading format (noted for Phase 3).
   The build fails if the total is not 317 or a reading contains anything other than hiragana (and `ー`).
2. **English meanings**: the original English GSR kanji pages are not available, so under R26's own fallback **every**
   kanji takes its meanings from **KANJIDIC2** (EDRDG, CC BY-SA 4.0), a public English kanji dictionary:
   - file `content-src/kanjidic/kanjidic2.xml.gz` (about 1.5 MB, downloaded once from
     `https://www.edrdg.org/kanjidic/kanjidic2.xml.gz` by T-2-05; private, git-ignored);
   - for each kanji, the `<meaning>` elements **without** an `m_lang` attribute (English only), in file order, at
     most **3**, trimmed;
   - KANJIDIC2 may have no entry for `々` (it is a symbol in JIS X 0208, not a kanji). The build has one built-in
     fallback meaning, `々` → `["repetition of the previous kanji"]` (a plain description, not source text). Any other
     kanji with no English meaning anywhere fails the build;
   - KANJIDIC2 also gives on/kun readings. They are used only to split furigana (ADR-010), never shown as Genki readings.
3. **Overrides**: `content-src/overrides/kanji-meanings.json` (optional, private) maps `"<kanji>": ["meaning", …]`
   (1–3 items) and wins over KANJIDIC2. Precedence: override → KANJIDIC2 → built-in fallback. The report counts
   `kanjiMeaningsFromOverride`, `kanjiMeaningsFromKanjidic` and `kanjiMeaningsFromFallback`.
4. The fork's French or English kanji meanings are **never read**, so French cannot leak (D5). Nothing is recovered from
   the git history of the English repository: removed pages stay removed.
5. Credit: the README states that the private pack is built with KANJIDIC2 data (EDRDG, CC BY-SA 4.0).

## Alternatives
- **Use the fork's meanings where they look English (L13–L23), KANJIDIC2 elsewhere**: needs a language heuristic that
  can let French through (L19 is mixed), and R26 names the original English pages, not the fork. Rejected.
- **Recover the removed English pages from the upstream git history**: the publisher asked for their removal. Rejected.
- **Hand-written meanings for 317 kanji**: possible later through the overrides file. Not the default.

## Consequences
- Meanings are short dictionary glosses (e.g. "eat, food"), not Genki's own wording. The user can adjust any kanji in the
  overrides file and rebuild.
- The same takedown affects R30.2 and R52.4 (grammar instructions and explanations, Phase 7). That question is raised in
  `docs/architecture.md` "Blocking questions for the PO". It does not block Phase 2.
