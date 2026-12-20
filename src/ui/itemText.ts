/** Words the browse and detail screens show for items (docs/architecture.md §10.6). Pure. */
import type { Category, Item, LessonItem } from '../domain/items';

/** R1 names. */
export const CATEGORY_LABELS: Readonly<Record<Category, string>> = {
  kana: 'Kanas',
  kanji: 'Kanjis',
  lesson: 'Lessons',
  reading: 'Reading',
};

export function isBrowsableCategory(value: string | undefined): value is Category {
  return value !== undefined && Object.hasOwn(CATEGORY_LABELS, value);
}

/** R35: 'to open (tr.)'; no suffix without transitivity. */
export function meaningWithTransitivity(meaning: string, transitivity?: 'tr' | 'intr'): string {
  return transitivity === undefined ? meaning : `${meaning} (${transitivity}.)`;
}

const SOURCE_LABELS: Readonly<Record<LessonItem['source'], string>> = {
  deck: 'Genki vocabulary list',
  ue: 'Useful Expressions',
  rw: 'Reading passage',
};

export function sourceLabel(source: LessonItem['source']): string {
  return SOURCE_LABELS[source];
}

export function itemPath(item: Item): string {
  return `/browse/${item.category}/${encodeURIComponent(item.id)}`;
}

/** '1 item', '228 items', '1,809 items'. */
export function itemCount(n: number): string {
  return n === 1 ? '1 item' : `${n.toLocaleString('en-US')} items`;
}

export const PAGE_SIZE = 50;
