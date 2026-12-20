import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { ContentRepository } from '../../../src/data/contentRepository';
import { FlashcardoDb } from '../../../src/data/db';
import { createDexieRepository } from '../../../src/data/dexieRepository';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';

const NOW = '2026-12-20T09:00:00.000Z';
const clock = (): Date => new Date(NOW);
let dbCount = 0;
const uniqueName = (): string => `flashcardo-contract-${++dbCount}`;

const ids = (items: readonly { id: string }[]): string[] => items.map((i) => i.id);

describe.each<[string, () => ContentRepository]>([
  ['dexie', () => createDexieRepository(new FlashcardoDb(uniqueName()), clock)],
  ['memory', () => createMemoryRepository(clock)],
])('ContentRepository (%s)', (_name, make) => {
  const pack = makeSyntheticPack();

  it('R24: no pack is stored before the first import', async () => {
    const repo = make();
    expect(await repo.getPackInfo()).toBeNull();
    expect(await repo.countItems('kanji')).toBe(0);
    expect(await repo.countItems('lesson')).toBe(0);
    expect(await repo.listItems({ category: 'lesson', offset: 0, limit: 10 })).toEqual([]);
    expect(await repo.lessonsOf('kanji')).toEqual([]);
    expect(await repo.getItem('kanji:山')).toBeNull();
  });

  it('R24: importing a pack stores its items and returns its summary with the import time', async () => {
    const repo = make();
    const info = await repo.replacePack(pack);
    expect(info).toEqual({
      packId: pack.packId,
      schemaVersion: 3,
      builtAt: pack.builtAt,
      importedAt: NOW,
      counts: pack.counts,
      kanjiCount: 3,
      lessonCount: 8,
      readingCount: 2,
      grammarCount: 2,
    });
    expect(await repo.getPackInfo()).toEqual(info);
    expect(await repo.countItems('kanji')).toBe(3);
    expect(await repo.countItems('lesson')).toBe(8);
    expect(await repo.getItem('kanji:山')).toEqual(pack.kanji[0]);
  });

  it('R24: importing a second pack replaces the first one completely', async () => {
    const repo = make();
    await repo.replacePack(pack);
    const [firstKanji] = pack.kanji;
    const lastLesson = pack.lessons[5];
    if (!firstKanji || !lastLesson) throw new Error('fixture');
    const second = makeSyntheticPack({ kanji: [firstKanji], lessons: [{ ...lastLesson, order: 0 }] });
    const info = await repo.replacePack(second);
    expect(info.packId).toBe(second.packId);
    expect(info).toMatchObject({ kanjiCount: 1, lessonCount: 1 });
    expect(await repo.countItems('kanji')).toBe(1);
    expect(await repo.countItems('lesson')).toBe(1);
    expect(await repo.getItem('kanji:川')).toBeNull();
    expect(await repo.getItem('lesson:deck:1000')).toBeNull();
    expect(ids(await repo.listItems({ category: 'lesson', offset: 0, limit: 10 }))).toEqual([lastLesson.id]);
  });

  it("R24: replacePack keeps the pack's JSON for sync", async () => {
    const repo = make();
    expect(await repo.getPackText()).toBeNull();
    await repo.replacePack(pack);
    const text = await repo.getPackText();
    expect(text === null ? null : JSON.parse(text)).toEqual(pack);
    const second = makeSyntheticPack({ kanji: pack.kanji.slice(0, 1) });
    await repo.replacePack(second);
    const again = await repo.getPackText();
    expect(again === null ? null : JSON.parse(again)).toEqual(second);
  });

  it('R38: the stored readings are listed in Genki order and read back whole', async () => {
    const repo = make();
    expect(await repo.listReadings()).toEqual([]);
    expect(await repo.getReading('reading:1-literacy-7')).toBeNull();
    const [first, second] = pack.readings ?? [];
    if (!first || !second) throw new Error('fixture');
    await repo.replacePack(
      makeSyntheticPack({
        readings: [
          { ...second, order: 0 },
          { ...first, order: 1 },
        ],
      }),
    );
    expect(await repo.listReadings()).toEqual([
      { id: second.id, lesson: 3, order: 0, title: second.title, ref: second.ref },
      { id: first.id, lesson: 1, order: 1, title: first.title, ref: first.ref },
    ]);
    expect(await repo.getReading(second.id)).toEqual({ ...second, order: 0 });
    expect(await repo.getReading('reading:9-nope')).toBeNull();
    await repo.replacePack(makeSyntheticPack({ readings: [first] }));
    expect((await repo.listReadings()).map((r) => r.id)).toEqual([first.id]);
  });

  it('R38: a version 1 pack gives no readings', async () => {
    const repo = make();
    await repo.replacePack(pack);
    const { readings: _r, ...v1 } = makeSyntheticPack();
    void _r;
    const info = await repo.replacePack({ ...v1, schemaVersion: 1 });
    expect(info.readingCount).toBe(0);
    expect(await repo.listReadings()).toEqual([]);
  });

  it('R52: grammar points are stored once and read back by id', async () => {
    const repo = make();
    expect(await repo.getGrammarPoint('l4-p1')).toBeNull();
    await repo.replacePack(pack);
    expect(await repo.getGrammarPoint('l4-p1')).toEqual(pack.grammarPoints?.[0]);
    expect(await repo.getGrammarPoint('l9-p9')).toBeNull();
    expect(await repo.getItem('lesson:gr:4-grammar-1')).toEqual(pack.lessons[6]);
    // A version 2 pack replaces them all.
    const { grammarPoints: _g, ...v2 } = makeSyntheticPack();
    void _g;
    const info = await repo.replacePack({ ...v2, schemaVersion: 2, lessons: v2.lessons.slice(0, 6) });
    expect(info.grammarCount).toBe(0);
    expect(await repo.getGrammarPoint('l4-p1')).toBeNull();
  });

  it('R25: the 228 Kanas items are available without any pack', async () => {
    const repo = make();
    expect(await repo.countItems('kana')).toBe(228);
    expect(await repo.listItems({ category: 'kana', offset: 0, limit: 5 })).toEqual(KANA_ITEMS.slice(0, 5));
    expect(ids(await repo.listItems({ category: 'kana', offset: 225, limit: 10 }))).toEqual(ids(KANA_ITEMS.slice(225)));
    expect(await repo.listItems({ category: 'kana', lesson: 3, offset: 0, limit: 5 })).toEqual([]);
    expect(await repo.countItems('kana', 3)).toBe(0);
    const someKana = KANA_ITEMS[42];
    expect(await repo.getItem(someKana?.id ?? '')).toEqual(someKana);
    expect(await repo.getItem('kana:not-a-kana')).toBeNull();
  });

  it('R24: items are listed in Genki order, page by page', async () => {
    const repo = make();
    await repo.replacePack(pack);
    const page = (offset: number) => repo.listItems({ category: 'lesson', offset, limit: 4 });
    // Genki order is `order`, not the id: 1002 comes before 1001.
    expect(ids(await page(0))).toEqual([
      'lesson:deck:1000',
      'lesson:deck:1002',
      'lesson:deck:1001',
      'lesson:deck:1003',
    ]);
    expect(ids(await page(4))).toEqual(ids(pack.lessons.slice(4)));
    expect(await page(8)).toEqual([]);
    expect(ids(await repo.listItems({ category: 'kanji', offset: 1, limit: 1 }))).toEqual(['kanji:川']);
  });

  it('R24: items can be filtered by lesson', async () => {
    const repo = make();
    await repo.replacePack(pack);
    expect(ids(await repo.listItems({ category: 'lesson', lesson: 3, offset: 0, limit: 10 }))).toEqual([
      'lesson:deck:1001',
      'lesson:deck:1003',
    ]);
    expect(ids(await repo.listItems({ category: 'lesson', lesson: 3, offset: 1, limit: 1 }))).toEqual([
      'lesson:deck:1003',
    ]);
    expect(await repo.countItems('lesson', 3)).toBe(2);
    expect(await repo.countItems('kanji', 4)).toBe(1);
    expect(await repo.countItems('lesson', 9)).toBe(0);
    expect(await repo.listItems({ category: 'kanji', lesson: 9, offset: 0, limit: 10 })).toEqual([]);
  });

  it('R24: the lessons of a category are listed once each, ascending', async () => {
    const repo = make();
    await repo.replacePack(pack);
    expect(await repo.lessonsOf('kanji')).toEqual([3, 4]);
    expect(await repo.lessonsOf('lesson')).toEqual([1, 2, 3, 4]);
  });

  it('R24: an item is found by id, and an unknown id gives null', async () => {
    const repo = make();
    await repo.replacePack(pack);
    expect(await repo.getItem('kanji:川')).toEqual(pack.kanji[1]);
    expect(await repo.getItem('lesson:deck:1003')).toEqual(pack.lessons[3]);
    expect(await repo.getItem('kanji:海')).toBeNull();
    expect(await repo.getItem('lesson:deck:999')).toBeNull();
  });

  it('R48: listAllItems and listItemIds give every item of a category in Genki order', async () => {
    const repo = make();
    expect(await repo.listAllItems('kanji')).toEqual([]);
    expect(await repo.listItemIds('lesson')).toEqual([]);
    await repo.replacePack(pack);
    const lessonOrder = [...pack.lessons].sort((a, b) => a.order - b.order);
    expect(await repo.listAllItems('lesson')).toEqual(lessonOrder);
    expect(await repo.listItemIds('lesson')).toEqual(ids(lessonOrder));
    expect(await repo.listAllItems('kanji')).toEqual(pack.kanji);
    expect(await repo.listItemIds('kanji')).toEqual(ids(pack.kanji));
    expect(await repo.listAllItems('kana')).toEqual(KANA_ITEMS);
    expect(await repo.listItemIds('kana')).toEqual(ids(KANA_ITEMS));
  });
});
