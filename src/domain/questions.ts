/** Multiple-choice questions (R19–R21, R27, R34, R36, R37, R50; ADR-012). */
import { pickDistractors } from './distractors';
import { SIDES, sideFace, sideTexts, type Face } from './faces';
import { formatsFor, type QuestionFormat, type WordFormat } from './formats';
import { isGrammar, isWord, type GrammarItem, type Item } from './items';
import type { RichNode } from './richText';
import { pickOne, shuffle } from './random';
import type { Rng } from './types';

export type { Face } from './faces';

export interface Option {
  readonly itemId: string;
  readonly face: Face;
}

export interface Question {
  readonly itemId: string;
  readonly format: QuestionFormat;
  readonly prompt: Face;
  /** R34: shown with the question, never in an option. */
  readonly hints: readonly string[];
  readonly options: readonly Option[];
  /** The first right option. */
  readonly correctIndex: number;
  /** Every right option, ascending: one for a word, one or more for a grammar cue (decisions.md 2026-12-20). */
  readonly correctIndexes: readonly number[];
  /** Grammar (ADR-021 §1): the page's instruction, its pictures, and the cue asked. */
  readonly instruction?: readonly RichNode[];
  readonly images?: Readonly<Record<string, string>>;
  readonly cue?: number;
}

export interface QuestionContext {
  /** Every item of the target's category (any learned state), for distractors and R33. */
  readonly categoryItems: readonly Item[];
  readonly isKanjiLearned: (kanji: string) => boolean;
  /** The cue of the item's previous answered question (grammar, ADR-021 §2). */
  readonly lastCueOf?: (itemId: string) => number | undefined;
}

/** The correct answer's face; a kanji reading is one of the kanji's readings, at random (R27). */
function correctFace(item: Item, format: WordFormat, rng: Rng): Face {
  const answerSide = SIDES[format][1];
  if (answerSide === 'reading' && item.category === 'kanji') {
    return { kind: 'reading', text: pickOne(rng, sideTexts(item, 'reading')) };
  }
  return sideFace(item, answerSide);
}

/**
 * A random valid format (R50) that has at least one valid wrong option; null when none works. `format` forces one
 * (it must be valid for the item now, R37.3).
 */
export function buildQuestion(item: Item, ctx: QuestionContext, rng: Rng, format?: QuestionFormat): Question | null {
  if (isGrammar(item)) return format === undefined || format === 'grammar-cue' ? grammarQuestion(item, ctx, rng) : null;
  const valid = formatsFor(item, ctx.isKanjiLearned).filter((f): f is WordFormat => f !== 'grammar-cue');
  const order = format === undefined ? shuffle(rng, valid) : valid.filter((f) => f === format);
  for (const f of order) {
    const correct = correctFace(item, f, rng);
    const distractors = pickDistractors(item, f, correct, ctx.categoryItems, rng);
    if (distractors.length === 0) continue;
    const options = shuffle(rng, [{ itemId: item.id, face: correct }, ...distractors]);
    return {
      itemId: item.id,
      format: f,
      // R36: no furigana in the written form → reading prompt.
      prompt: sideFace(item, SIDES[f][0], f !== 'written-to-reading'),
      hints: isWord(item) ? item.hints : [],
      options,
      correctIndex: options.findIndex((o) => o.itemId === item.id),
      correctIndexes: [options.findIndex((o) => o.itemId === item.id)],
    };
  }
  return null;
}

/**
 * R30: one cue of the page, not the previous one when the page has several, with its authored options shuffled. The
 * options are the page's own: no wrong option is generated (R50 exception), so R33 does not apply.
 */
function grammarQuestion(item: GrammarItem, ctx: QuestionContext, rng: Rng): Question | null {
  const last = ctx.lastCueOf?.(item.id);
  const all = item.cues.map((_, n) => n);
  // The schema gives every page at least one cue, so a choice always remains.
  const cueIndex = pickOne(rng, all.length > 1 ? all.filter((n) => n !== last) : all);
  const cue = item.cues[cueIndex];
  if (cue === undefined) return null;
  const order = shuffle(
    rng,
    cue.options.map((_, n) => n),
  );
  const options = order.map((n) => ({ itemId: item.id, face: { kind: 'rich', nodes: cue.options[n] ?? [] } as const }));
  const correctIndexes = order.flatMap((n, at) => (cue.correct.includes(n) ? [at] : []));
  return {
    itemId: item.id,
    format: 'grammar-cue',
    prompt: { kind: 'rich', nodes: cue.prompt },
    hints: [],
    options,
    correctIndex: correctIndexes[0] ?? 0,
    correctIndexes,
    instruction: item.instruction,
    images: item.images,
    cue: cueIndex,
  };
}
