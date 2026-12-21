# ADR-012 — Question formats, faces and the distractor algorithm

Status: accepted (2026-12-20, Phase 3) · Requirements: R19–R21, R25, R27, R33–R37, R50

## Context
Every multiple-choice question has 4 options (R50). Wrong options must look plausible (same subtype, nearest lessons)
and must never also be a right answer (R33). Japanese is shown with furigana that depends on which kanji are learned
(R36), so a question cannot be plain strings: the UI needs the written-form segments.

## Decision
1. **Formats** (`formats.ts`): kana `kana-to-romaji`, `romaji-to-kana` (R25); kanji `kanji-to-meaning`,
   `meaning-to-kanji`, `kanji-to-reading` (R27; only with a reading); words and expressions `word-to-meaning`,
   `meaning-to-word`, `written-to-reading` (R37; only when the written form has kanji and each is a learned Kanjis item,
   checked when the question is built). One is picked at random among the valid ones (R50).
2. **Faces** (`questions.ts`): `kana`, `romaji`, `kanji`, `reading`, `meaning`, and `word { segments, furigana }`.
   `furigana` is false only for the `written-to-reading` prompt (R36). A meaning face shows the senses with "(tr.)" /
   "(intr.)" (R35): kanji senses joined with ", ", word senses with "; ". Hints are on the question, never in an option
   (R34).
3. **Keys for R33**, per format: the *prompt keys* of an item (what the prompt would show) and its *answer keys* (every
   answer that would be right for it: all readings of a kanji, all senses of a meaning). Keys are compared after NFKC,
   lower case and trimming. The right answers for a question are the answer keys of every item of the category whose
   prompt keys meet the target's (e.g. "ji" → じ and ぢ). A candidate is invalid when its option is one of them, when
   its option text is already offered, or, for words, when it shares the written form, the reading or any sense with
   the target (R33's "same written form, reading or meaning").
4. **Search order** (R50): same subtype (kana: same script, basic and extended katakana together); grouped by lesson
   distance 0, 1, 2, …; shuffled inside each group; the first 3 valid are taken. Kanji readings: the right option is one
   random reading of the target; a distractor shows one random reading of its kanji that is not a reading of the target
   (R27). "A reading of the target" includes the valid readings that Genki does not teach (`KanjiItem.alsoRead`, amended
   2026-12-21 after the final review, §6).
5. **Shortage**: if fewer than 3 valid distractors exist (only in tiny packs), the question has fewer options; a format
   with no valid distractor is not used, and `buildQuestion` returns null when no format works.
6. **Readings Genki does not teach** (amended 2026-12-21, final review change 1; R27). The pack's kanji carry `alsoRead`:
   every on'yomi and kun'yomi that KANJIDIC2 lists for the kanji and that `on` and `kun` lack, in hiragana, kun'yomi both
   as the stem and with the okurigana. The engine only uses it to refuse wrong options; no screen shows it. `alsoRead` is
   required from **pack schema version 4** (which is otherwise version 3); versions 1 to 3 still import, without this
   protection until the pack is rebuilt. An app older than this change rejects a version 4 pack received through sync
   until it is updated.

## Consequences
- The engine needs all the items of the category (at most about 2,550), not only learned ones: Phase 4 loads them once
  per session.
- Faces keep the UI free of rule logic, and `WrittenForm` renders `word` faces as it already does in the browser.
