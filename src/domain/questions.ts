/** Multiple-choice questions (R19–R21, R27, R34, R36, R37, R50; ADR-012). */
import { pickDistractors } from './distractors';
import { SIDES, sideFace, sideTexts, type Face } from './faces';
import { formatsFor, type QuestionFormat } from './formats';
import type { Item } from './items';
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
  readonly correctIndex: number;
}

export interface QuestionContext {
  /** Every item of the target's category (any learned state), for distractors and R33. */
  readonly categoryItems: readonly Item[];
  readonly isKanjiLearned: (kanji: string) => boolean;
}

/** The correct answer's face; a kanji reading is one of the kanji's readings, at random (R27). */
function correctFace(item: Item, format: QuestionFormat, rng: Rng): Face {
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
  const valid = formatsFor(item, ctx.isKanjiLearned);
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
      hints: item.category === 'lesson' ? item.hints : [],
      options,
      correctIndex: options.findIndex((o) => o.itemId === item.id),
    };
  }
  return null;
}
