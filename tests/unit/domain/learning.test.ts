import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { Item } from '../../../src/domain/items';
import { nextItemsToLearn, planLearningChecks, weakOlderItems } from '../../../src/domain/learning';
import { seededRng } from '../../../src/domain/random';
import { makeProgress, type ItemState } from '../../support/make-progress';
import { wordItem } from '../../support/make-items';

/** Two words per lesson, lessons 0–5, in Genki order. */
const WORDS = [0, 1, 2, 3, 4, 5].flatMap((lesson) => [
  wordItem(`a${lesson}`, `あ${lesson}`, { lesson }),
  wordItem(`b${lesson}`, `い${lesson}`, { lesson }),
]);
const ids = (items: readonly Item[]): string[] => items.map((i) => i.id);
const idAt = (i: number): string => (WORDS[i] as Item).id;
const learnedFirst = (count: number, state: (i: number) => ItemState = () => ({ score: 0 })) =>
  makeProgress(Object.fromEntries(WORDS.slice(0, count).map((w, i) => [w.id, state(i)])));

describe('learning plan', () => {
  it('R48: Learning offers the next N unlearned items in Genki order', () => {
    expect(ids(nextItemsToLearn(WORDS, makeProgress({}), 5, null))).toEqual(ids(WORDS.slice(0, 5)));
    // Learned items are skipped, wherever they are.
    const progress = makeProgress({
      [idAt(0)]: { score: 3 },
      [idAt(2)]: { score: 0 },
      [idAt(1)]: { score: 0, learned: false },
    });
    expect(ids(nextItemsToLearn(WORDS, progress, 3, null))).toEqual([idAt(1), idAt(3), idAt(4)]);
  });

  it('R48: with a start lesson, Learning takes the unlearned items from that lesson onwards, then the earliest ones', () => {
    const progress = makeProgress({ [idAt(6)]: { score: 0 } });
    expect(ids(nextItemsToLearn(WORDS, progress, 4, 3))).toEqual([idAt(7), idAt(8), idAt(9), idAt(10)]);
    // Lessons 4 and 5 learned: after lesson 3 it wraps to the earliest unlearned items.
    const late = makeProgress(Object.fromEntries(WORDS.slice(8).map((w) => [w.id, { score: 0 }])));
    expect(ids(nextItemsToLearn(WORDS, late, 4, 3))).toEqual([idAt(6), idAt(7), idAt(0), idAt(1)]);
  });

  it('R48: Kanas have no start lesson', () => {
    const progress = makeProgress({ [(KANA_ITEMS[0] as Item).id]: { score: 0 } });
    expect(ids(nextItemsToLearn(KANA_ITEMS, progress, 5, null))).toEqual(ids(KANA_ITEMS.slice(1, 6)));
    expect(KANA_ITEMS.every((k) => k.lesson === null)).toBe(true);
  });

  it('R48: the checks mix the new items with the 3 learned items with the lowest scores', () => {
    const scores = [5, 2, 9, 2, 7, 0];
    const progress = learnedFirst(6, (i) => ({ score: scores[i] as number }));
    expect(ids(weakOlderItems(WORDS, progress))).toEqual([idAt(5), idAt(1), idAt(3)]);
    const newIds = ids(nextItemsToLearn(WORDS, progress, 2, null));
    const checks = planLearningChecks(newIds, [idAt(5), idAt(1), idAt(3)], seededRng(1));
    expect([...checks].sort()).toEqual([...newIds, idAt(5), idAt(1), idAt(3)].sort());
  });

  it('R48: weak-item ties go to the least recently asked, then to Genki order', () => {
    const asked: Record<number, number | null> = { 0: 500, 1: 100, 2: null, 3: 100, 4: null };
    const progress = learnedFirst(5, (i) => ({ score: 4, lastAskedAt: asked[i] ?? null }));
    // Never asked first (2, 4 in Genki order), then the oldest asked (1 before 3 by Genki order), then 0.
    expect(ids(weakOlderItems(WORDS, progress))).toEqual([idAt(2), idAt(4), idAt(1)]);
    expect(ids(weakOlderItems(WORDS, progress, 5))).toEqual([idAt(2), idAt(4), idAt(1), idAt(3), idAt(0)]);
  });

  it('R48: with fewer than 3 learned items, every learned item is checked', () => {
    const progress = makeProgress({
      [idAt(4)]: { score: 1 },
      [idAt(2)]: { score: 6 },
      [idAt(0)]: { score: 0, learned: false },
    });
    expect(ids(weakOlderItems(WORDS, progress))).toEqual([idAt(4), idAt(2)]);
    expect(weakOlderItems(WORDS, makeProgress({}))).toEqual([]);
  });

  it('R48: every new item is checked at least once and the order is shuffled', () => {
    const newIds = ids(WORDS.slice(0, 5));
    const weak = ids(WORDS.slice(6, 9));
    const orders = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const checks = planLearningChecks(newIds, weak, seededRng(seed));
      expect(checks).toHaveLength(8);
      expect([...checks].sort()).toEqual([...newIds, ...weak].sort());
      orders.add(checks.join(','));
    }
    expect(orders.size).toBeGreaterThan(50);
    expect(orders.has([...newIds, ...weak].join(','))).toBe(orders.size === 1);
  });

  it('R10: with everything learned, Learning offers nothing', () => {
    const progress = learnedFirst(WORDS.length);
    expect(nextItemsToLearn(WORDS, progress, 5, null)).toEqual([]);
    expect(nextItemsToLearn(WORDS, progress, 5, 3)).toEqual([]);
  });
});
