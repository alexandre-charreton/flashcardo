/** Learning session plan (R10, R48; architecture §12.5). The `learned` events are written by the UI (R48.3, R43). */
import type { Item } from './items';
import { isLearned, type Progress } from './progress';
import { shuffle } from './random';
import type { Rng } from './types';

/** R48.2: weak older items mixed into the checks. */
export const WEAK_ITEM_COUNT = 3;

/**
 * `categoryItems` in Genki order. With `fromLesson`, unlearned items of that lesson onwards first, then the earliest
 * ones (R48.1). Items without a lesson (kana) keep their place.
 */
export function nextItemsToLearn<T extends Item>(
  categoryItems: readonly T[],
  progress: Progress,
  n: number,
  fromLesson: number | null,
): T[] {
  const unlearned = categoryItems.filter((item) => !isLearned(progress, item.id));
  if (fromLesson === null) return unlearned.slice(0, n);
  const before = (item: T): boolean => item.lesson !== null && item.lesson < fromLesson;
  return [...unlearned.filter((item) => !before(item)), ...unlearned.filter(before)].slice(0, n);
}

/** Before any timestamp (timestamps are ms since the epoch). */
const NEVER_ASKED = -1;

/** The `count` learned items with the lowest scores; ties: least recently asked (never asked first), then Genki order. */
export function weakOlderItems<T extends Item>(
  categoryItems: readonly T[],
  progress: Progress,
  count = WEAK_ITEM_COUNT,
): T[] {
  const learned = categoryItems.flatMap((item) => {
    const state = progress.items.get(item.id);
    return state && state.learnedAt !== null
      ? [{ item, score: state.score, asked: state.lastAskedAt ?? NEVER_ASKED }]
      : [];
  });
  // The sort is stable, so Genki order (the input order) settles the last tie.
  learned.sort((a, b) => a.score - b.score || a.asked - b.asked);
  return learned.slice(0, count).map((entry) => entry.item);
}

/** Every new and weak item once, shuffled (R48.2). */
export function planLearningChecks(newItemIds: readonly string[], weakItemIds: readonly string[], rng: Rng): string[] {
  return shuffle(rng, [...newItemIds, ...weakItemIds]);
}
