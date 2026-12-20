/** In-memory ContentRepository for component tests (docs/architecture.md §10.5). Same behaviour as the Dexie one,
 *  proven by tests/unit/data/contentRepository.contract.test.ts. */
import type { ContentPack, ReadingEntry } from '../../src/content/schema';
import { KANA_ITEMS, kanaItemById } from '../../src/content/kana';
import type { ContentRepository, PackInfo } from '../../src/data/contentRepository';
import { summaryOf } from '../../src/data/dexieRepository';
import { kanaCount, kanaPage, packInfoOf } from '../../src/data/kanaPages';
import type { GrammarItem, GrammarPoint, KanjiItem, LessonItem } from '../../src/domain/items';

export function createMemoryRepository(now: () => Date, initial?: ContentPack): ContentRepository {
  let info: PackInfo | null = initial ? packInfoOf(initial, now().toISOString()) : null;
  let items: (KanjiItem | LessonItem | GrammarItem)[] = initial ? [...initial.kanji, ...initial.lessons] : [];
  let packText: string | null = initial ? JSON.stringify(initial) : null;
  let readings: ReadingEntry[] = structuredClone(initial?.readings ?? []);
  let grammarPoints: GrammarPoint[] = structuredClone(initial?.grammarPoints ?? []);

  const select = (category: 'kanji' | 'lesson', lesson?: number) =>
    items
      .filter((i) => i.category === category && (lesson === undefined || i.lesson === lesson))
      .sort((a, b) => a.order - b.order);

  return {
    getPackInfo: () => Promise.resolve(info),
    replacePack(pack) {
      info = packInfoOf(pack, now().toISOString());
      items = structuredClone([...pack.kanji, ...pack.lessons]);
      packText = JSON.stringify(pack);
      readings = structuredClone(pack.readings ?? []);
      grammarPoints = structuredClone(pack.grammarPoints ?? []);
      return Promise.resolve(info);
    },
    getPackText: () => Promise.resolve(packText),
    listReadings: () => Promise.resolve([...readings].sort((a, b) => a.order - b.order).map(summaryOf)),
    getReading: (id) => Promise.resolve(structuredClone(readings.find((r) => r.id === id) ?? null)),
    getGrammarPoint: (id) => Promise.resolve(structuredClone(grammarPoints.find((p) => p.id === id) ?? null)),
    countItems(category, lesson) {
      if (category === 'kana') return Promise.resolve(lesson === undefined ? kanaCount() : 0);
      return Promise.resolve(select(category, lesson).length);
    },
    listItems({ category, lesson, offset, limit }) {
      if (category === 'kana') return Promise.resolve(lesson === undefined ? kanaPage(offset, limit) : []);
      return Promise.resolve(select(category, lesson).slice(offset, offset + limit));
    },
    lessonsOf(category) {
      return Promise.resolve([...new Set(select(category).map((i) => i.lesson))].sort((a, b) => a - b));
    },
    getItem(id) {
      if (id.startsWith('kana:')) return Promise.resolve(kanaItemById(id) ?? null);
      return Promise.resolve(items.find((i) => i.id === id) ?? null);
    },
    listAllItems(category) {
      return Promise.resolve(category === 'kana' ? [...KANA_ITEMS] : select(category));
    },
    listItemIds(category) {
      return Promise.resolve((category === 'kana' ? KANA_ITEMS : select(category)).map((i) => i.id));
    },
  };
}
