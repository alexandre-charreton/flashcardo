import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { Item } from '../../../src/domain/items';
import { itemsLeftToUnlock, normalizeTypedAnswer, typedAnswerMatches } from '../../../src/domain/readingRules';
import { kanjiItem, wordItem } from '../../support/make-items';

const KANJI = [
  kanjiItem('一', { lesson: 3 }),
  kanjiItem('二', { lesson: 3 }),
  kanjiItem('三', { lesson: 4 }),
  kanjiItem('四', { lesson: 6 }),
];
const LESSONS = [
  wordItem('ゼロ', 'ぜろ', { lesson: 0 }),
  wordItem('いち', 'いち', { lesson: 1 }),
  wordItem('に', 'に', { lesson: 2, subtype: 'expression' }),
  wordItem('さん', 'さん', { lesson: 3 }),
  wordItem('よん', 'よん', { lesson: 4 }),
  wordItem('ご', 'ご', { lesson: 5 }),
];
const ALL: readonly Item[] = [...KANA_ITEMS, ...KANJI, ...LESSONS];
const learnedSet = (items: readonly Item[]) => {
  const set = new Set(items.map((i) => i.id));
  return (id: string): boolean => set.has(id);
};

describe('reading rules', () => {
  it('R39: the readings of lesson N need every kana and every Kanjis and Lessons item of lessons 1 to N', () => {
    const upTo4 = [...KANA_ITEMS, ...KANJI.slice(0, 3), ...LESSONS.slice(1, 5)];
    expect(itemsLeftToUnlock(4, ALL, learnedSet(upTo4))).toEqual({ kana: 0, kanji: 0, lesson: 0 });
    // One kana missing locks every lesson.
    expect(itemsLeftToUnlock(1, ALL, learnedSet(upTo4.slice(1)))).toEqual({ kana: 1, kanji: 0, lesson: 0 });
    // Lesson 5 also needs the lesson-5 word.
    expect(itemsLeftToUnlock(5, ALL, learnedSet(upTo4))).toEqual({ kana: 0, kanji: 0, lesson: 1 });
  });

  it('R39: lesson-0 items and items of later lessons are not required', () => {
    const withoutZeroAndLater = [...KANA_ITEMS, ...KANJI.slice(0, 2), ...LESSONS.slice(1, 4)];
    expect(itemsLeftToUnlock(3, ALL, learnedSet(withoutZeroAndLater))).toEqual({ kana: 0, kanji: 0, lesson: 0 });
  });

  it('R39: the counts say how many items are still to learn per category', () => {
    expect(itemsLeftToUnlock(4, ALL, () => false)).toEqual({ kana: KANA_ITEMS.length, kanji: 3, lesson: 4 });
    expect(KANA_ITEMS.length).toBe(228);
    expect(itemsLeftToUnlock(23, ALL, learnedSet(KANA_ITEMS.slice(0, 200)))).toEqual({ kana: 28, kanji: 4, lesson: 5 });
  });

  it('R40: full-width and half-width, letter case, 。、, surrounding spaces and katakana are ignored', () => {
    expect(normalizeTypedAnswer('  ＴＯＫＹＯ ')).toBe('tokyo');
    expect(normalizeTypedAnswer('ｺｰﾋｰ')).toBe('こーひー');
    expect(normalizeTypedAnswer('はい、そうです。')).toBe('はいそうです');
    expect(normalizeTypedAnswer('ヴァイオリン')).toBe('ゔぁいおりん');
    expect(normalizeTypedAnswer('１２３')).toBe('123');
    // The whole katakana block converts, small ヵ ヶ included; ー stays.
    expect(normalizeTypedAnswer('ァヵヶー')).toBe('ぁゕゖー');
    expect(typedAnswerMatches(' コーヒー。', ['こーひー'])).toBe(true);
    expect(typedAnswerMatches('Ｂ', ['b'])).toBe(true);
    expect(typedAnswerMatches('こうひい', ['コーヒー'])).toBe(false);
    // Inner spaces are not surrounding spaces.
    expect(typedAnswerMatches('にほん ご', ['にほんご'])).toBe(false);
  });

  it('R40: any accepted alternate matches', () => {
    const accepted = ['にほんご', '日本語', 'Nihongo'];
    expect(typedAnswerMatches('日本語', accepted)).toBe(true);
    expect(typedAnswerMatches('ニホンゴ', accepted)).toBe(true);
    expect(typedAnswerMatches('nihongo', accepted)).toBe(true);
    expect(typedAnswerMatches('えいご', accepted)).toBe(false);
    expect(typedAnswerMatches('えいご', [])).toBe(false);
  });

  it('R40: an empty answer is wrong', () => {
    for (const given of ['', '   ', '。', ' 、。 ']) {
      expect(typedAnswerMatches(given, ['', 'はい'])).toBe(false);
    }
  });
});
