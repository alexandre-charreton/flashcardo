/** Reading rules that need no reading data: unlock counts (R39) and typed-answer matching (R40). Architecture §12.7. */
import type { Item } from './items';

export interface ItemsLeft {
  readonly kana: number;
  readonly kanji: number;
  readonly lesson: number;
}

/** Unlearned kana (all), and unlearned Kanjis / Lessons items of lessons 1..N. All zero = unlocked (R39). */
export function itemsLeftToUnlock(
  lesson: number,
  items: readonly Item[],
  isLearned: (itemId: string) => boolean,
): ItemsLeft {
  const left = { kana: 0, kanji: 0, lesson: 0 };
  for (const item of items) {
    if (isLearned(item.id)) continue;
    const required = item.category === 'kana' || (item.lesson !== null && item.lesson >= 1 && item.lesson <= lesson);
    if (required) left[item.category] += 1;
  }
  return left;
}

/** Katakana ァ (U+30A1) … ヶ (U+30F6) and their hiragana, 0x60 lower. ー and other marks stay. */
const KATAKANA = /[\u30a1-\u30f6]/g;

/** NFKC, lower case, katakana → hiragana, 。、 removed, trimmed (R40). */
export function normalizeTypedAnswer(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(KATAKANA, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[。、]/g, '')
    .trim();
}

/** True when the normalised answer equals a normalised accepted form; an empty answer is wrong (R40). */
export function typedAnswerMatches(given: string, accepted: readonly string[]): boolean {
  const answer = normalizeTypedAnswer(given);
  return answer !== '' && accepted.some((form) => normalizeTypedAnswer(form) === answer);
}
