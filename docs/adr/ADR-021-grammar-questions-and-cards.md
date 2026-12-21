# ADR-021 — Grammar questions, cue choice, timer and the grammar card

Status: accepted (2026-12-20, Phase 7) · Requirements: R13–R16, R22, R30, R47, R48, R50, R52.4, D3

## Context
R30: a grammar item has one question format: the page's instruction, then one of the page's cues chosen at random (not
the same cue as the previous question on this item when the page has more than one), with that cue's hand-written
options. It is scored like every other item, with double the normal time (R30.1). The Learn card is R52.4. The engine
of Phase 3 builds questions from item faces (ADR-012); grammar has no faces of that kind.

## Decision
1. **Format**: `QuestionFormat` gains `'grammar-cue'`; `formatsFor(grammar item)` is `['grammar-cue']`, and grammar
   items get no other format. `Face` gains `{ kind: 'rich', nodes: RichNode[] }`. `Question` gains optional
   `instruction: RichNode[]`, `images: Record<file, dataUrl>` and `cue: number`. For a grammar question, the prompt is
   the cue's prompt as a rich face, and the options are the cue's options as rich faces (`itemId` = the grammar item for
   each), shuffled; `correctIndex` points at the first authored correct one and `correctIndexes` lists every correct one (a
   cue may have several, decisions.md "Grammar cues with several correct options"); picking any of them is a correct
   answer, and the feedback marks them all. No distractor is generated (R50 exception), so
   R33 does not apply.
2. **Cue choice**: `QuestionContext` gains `lastCueOf(itemId): number | undefined`. With more than one cue, the cue is
   chosen at random among the others; otherwise cue 0. The previous cue comes from the log: `AnswerEvent` gains an
   optional `cue` (integer ≥ 0, written for grammar answers only), `projectProgress` keeps `lastCue` per item from the
   latest answer that has one, and the sync schema accepts the optional field (D3). A previous question that was never
   answered (a session left mid-question) does not count.
3. **Timer**: the practice screen asks `timeAllowedMs(score, settings, 'grammar')` for grammar items (R30.1); the bar
   and countdown are unchanged (R22). Learning checks stay untimed (R48).
4. **Scoring and pools**: unchanged; grammar items are Lessons items in every pool, spacing rule and Learning session
   (R13–R18, R44, R45, R48).
5. **Question view**: for a grammar question the view shows the instruction (rich, with tables and pictures), then the
   cue, then the options. Hints (R34) do not apply. The instruction sits in a box of bounded height (30 % of the screen,
   at most 18rem) that scrolls both ways and that the keyboard can reach, so the cue and the first options are on screen
   while the time runs (amended 2026-12-21, final review change 2: at first long instructions scrolled with the page, and
   on a phone 8 of the 214 real items opened with no option in view).
6. **Learn card** (R52.4), in order: the point's name (`title`), the explanation (`getGrammarPoint(pointId).body`, none
   without a link), the instruction, 2 worked examples (the first 2 cues: prompt → correct option; 1 when the page has
   1 cue), the lesson. The explanation sits in a scroll box of bounded height, so "Next" stays on screen.
7. **Browse**: a grammar row shows the title, the book page (`ref`, since pages share titles), a "grammar" label and the lesson; the item detail shows the Learn card's
   content.

## Alternatives
- **Keep the previous cue only in memory**: "the previous question on this item" spans sessions and devices; the
  answer event already syncs. Rejected.
- **A separate grammar question type outside `Question`**: the runner, feedback, timer and recorder would need a second
  path. Rejected: one more face kind keeps one path.

## Consequences
- Grammar questions render through `RichText`, so their markup stays safe (ADR-018 §2).
- Old events without `cue` remain valid; the first grammar question of an item picks any cue.
