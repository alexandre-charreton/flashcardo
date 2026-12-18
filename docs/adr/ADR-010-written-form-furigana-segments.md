# ADR-010 — Furigana segments for written forms, computed at build time

Status: accepted (2026-12-19, Phase 2) · Requirements: R36, R37.1

## Context
R36: furigana appears above every kanji of a Lessons word that the user has not learned yet. When the reading cannot be
split per kanji (e.g. 今日), it covers the whole word as long as any of its kanji is unlearned. The deck gives only the
whole-word reading (no per-kanji ruby, apkg report §8.1). The display happens in Phase 4, but the data must be in the pack.

## Decision
A pure function `segmentWrittenForm(written, reading, candidates)` in `src/domain/writtenForm.ts`, run by the build:
1. Fold katakana to hiragana on both sides **for matching only**. The output keeps the original text.
2. Split `written` into runs: kanji runs (CJK ideographs and `々`) and other runs (kana, `～`, punctuation,
   parentheses…). Build an anchored pattern where each other run is a literal and each kanji run is a lazy capture
   group (`(.+?)`). Match it against `reading`.
   - No match: **one whole-word segment** `{ text: written, reading, kanji: all kanji }` (R36's "cannot be split").
   - Match: one segment per run. A kana run has no reading. A kanji run has the captured reading.
3. A kanji run of several kanji is split further when its reading can be partitioned into per-kanji readings. The
   candidates per kanji are the Genki readings (GSR fork) plus the KANJIDIC2 on (to hiragana) and kun (stem before `.`,
   leading/trailing `-` removed). Each candidate is also tried with the first kana voiced (rendaku: か→が, は→ば/ぱ, …)
   and with a final つ/く/ち/き replaced by っ (gemination). `々` takes the previous kanji's candidates. The search is
   depth-first, with candidates tried longest first, and takes the first full partition. If none exists, the run stays
   one segment covering all its kanji. For 今日 the run is the whole word, so this matches R36's example exactly.
4. Output: `WrittenSegment[] = { text, reading?, kanji: string[] }[]`, where `kanji` is non-empty iff `reading` is set.
   The display rule in Phase 4 is: show a segment's reading when any kanji in `segment.kanji` is not learned.
5. `kanjiOf(written)`: the distinct kanji in order, with `々` resolved to the previous kanji (R37.1).

## Alternatives
- **Always whole-word furigana**: simple, but it hides which kanji is unknown, which R36 asks for ("above every kanji …
  not yet learned"). Rejected.
- **A tokenizer or dictionary (kuromoji, JMdict furigana)**: a big dependency for about 900 words. The alignment above
  handles okurigana and most compounds. Rejected.

## Consequences
- The rule is deterministic and unit-tested with synthetic words. The build report counts the segment kinds
  (`furiganaPerKanji`, `furiganaPerRun`, `furiganaWholeWord`).
- A wrong split is corrected later through an override file `content-src/overrides/furigana.json` (`written|reading` →
  segments) if needed. The hook is designed now (T-2-07) but it is optional.
