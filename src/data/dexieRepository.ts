/** The app's ContentRepository on Dexie (ADR-008, docs/architecture.md §10.5). */
import Dexie from 'dexie';
import { KANA_ITEMS, kanaItemById } from '../content/kana';
import type { Item } from '../domain/items';
import type { ReadingEntry } from '../content/schema';
import type { ContentRepository, PackInfo, ReadingSummary } from './contentRepository';
import type { FlashcardoDb } from './db';
import { kanaCount, kanaPage, packInfoOf } from './kanaPages';

export const summaryOf = (r: ReadingEntry): ReadingSummary => ({
  id: r.id,
  lesson: r.lesson,
  order: r.order,
  title: r.title,
  ref: r.ref,
});

/** Returns a plain object (not a class instance) so it can be wrapped by spreading. */
export function createDexieRepository(db: FlashcardoDb, now: () => Date): ContentRepository {
  const inLesson = (category: 'kanji' | 'lesson', lesson: number) =>
    db.items.where('[category+lesson]').equals([category, lesson]);
  const inCategory = (category: 'kanji' | 'lesson') =>
    db.items.where('[category+order]').between([category, Dexie.minKey], [category, Dexie.maxKey]);

  return {
    async getPackInfo(): Promise<PackInfo | null> {
      const row = await db.meta.get('pack');
      if (!row) return null;
      return {
        packId: row.packId,
        schemaVersion: row.schemaVersion,
        builtAt: row.builtAt,
        importedAt: row.importedAt,
        counts: row.counts,
        kanjiCount: row.kanjiCount,
        lessonCount: row.lessonCount,
        // Rows stored before Phase 6 have no reading count, before Phase 7 no grammar count.
        readingCount: row.readingCount ?? 0,
        grammarCount: row.grammarCount ?? 0,
      };
    },

    async replacePack(pack) {
      const info = packInfoOf(pack, now().toISOString());
      // Any error aborts the transaction, so the previous pack stays: no catch here.
      await db.transaction('rw', [db.meta, db.items, db.packFile, db.readings, db.grammarPoints], async () => {
        await db.items.clear();
        await db.items.bulkPut([...pack.kanji, ...pack.lessons]);
        await db.readings.clear();
        await db.readings.bulkPut([...(pack.readings ?? [])]);
        await db.grammarPoints.clear();
        await db.grammarPoints.bulkPut([...(pack.grammarPoints ?? [])]);
        await db.meta.put({ key: 'pack', ...info });
        await db.packFile.put({ key: 'pack', text: JSON.stringify(pack) });
      });
      return info;
    },

    async listReadings(): Promise<ReadingSummary[]> {
      const rows = await db.readings.orderBy('order').toArray();
      return rows.map(summaryOf);
    },

    async getReading(id): Promise<ReadingEntry | null> {
      return (await db.readings.get(id)) ?? null;
    },

    async getGrammarPoint(id) {
      return (await db.grammarPoints.get(id)) ?? null;
    },

    async getPackText() {
      return (await db.packFile.get('pack'))?.text ?? null;
    },

    async countItems(category, lesson) {
      if (category === 'kana') return lesson === undefined ? kanaCount() : 0;
      return lesson === undefined ? inCategory(category).count() : inLesson(category, lesson).count();
    },

    async listItems({ category, lesson, offset, limit }): Promise<Item[]> {
      if (category === 'kana') return lesson === undefined ? kanaPage(offset, limit) : [];
      if (lesson === undefined) return inCategory(category).offset(offset).limit(limit).toArray();
      const sorted = await inLesson(category, lesson).sortBy('order');
      return sorted.slice(offset, offset + limit);
    },

    async lessonsOf(category) {
      const keys = await db.items
        .where('[category+lesson]')
        .between([category, Dexie.minKey], [category, Dexie.maxKey])
        .uniqueKeys();
      // Compound keys come back as [category, lesson], already in ascending order.
      return keys.flatMap((k) => (Array.isArray(k) && typeof k[1] === 'number' ? [k[1]] : []));
    },

    async getItem(id) {
      if (id.startsWith('kana:')) return kanaItemById(id) ?? null;
      return (await db.items.get(id)) ?? null;
    },

    async listAllItems(category) {
      if (category === 'kana') return [...KANA_ITEMS];
      return inCategory(category).toArray();
    },

    async listItemIds(category) {
      if (category === 'kana') return KANA_ITEMS.map((i) => i.id);
      // Primary keys in [category+order] index order: Genki order without reading the rows.
      return inCategory(category).primaryKeys();
    },
  };
}
