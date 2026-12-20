import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { ContentPack } from '../../../src/content/schema';
import { FlashcardoDb } from '../../../src/data/db';
import { createDexieRepository } from '../../../src/data/dexieRepository';
import { makeSyntheticPack } from '../../support/make-pack';

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');

describe('Dexie content repository', () => {
  it('R24: the stored pack survives reopening the database', async () => {
    const pack = makeSyntheticPack();
    const first = new FlashcardoDb('flashcardo-reopen');
    const info = await createDexieRepository(first, clock).replacePack(pack);
    first.close();
    const again = createDexieRepository(new FlashcardoDb('flashcardo-reopen'), clock);
    expect(await again.getPackInfo()).toEqual(info);
    expect(await again.countItems('lesson')).toBe(8);
    expect(await again.getItem('kanji:田')).toEqual(pack.kanji[2]);
  });

  it('R24: a failed import leaves the previous pack in place', async () => {
    const repo = createDexieRepository(new FlashcardoDb('flashcardo-abort'), clock);
    const pack = makeSyntheticPack();
    const before = await repo.replacePack(pack);
    const [lesson] = pack.lessons;
    if (!lesson) throw new Error('fixture');
    // An item without a key: IndexedDB rejects it, so the whole transaction must abort. The cast is the point of the test.
    const broken = { ...lesson, id: undefined } as unknown as ContentPack['lessons'][number];
    const bad = makeSyntheticPack({ kanji: [], lessons: [...pack.lessons.slice(1), broken] });
    await expect(repo.replacePack(bad)).rejects.toThrow();
    expect(await repo.getPackInfo()).toEqual(before);
    expect(await repo.countItems('kanji')).toBe(3);
    expect(await repo.countItems('lesson')).toBe(8);
    expect(await repo.getPackText()).toBe(JSON.stringify(pack));
  });

  it('R24: the database has the version-5 stores and indexes', async () => {
    const db = new FlashcardoDb('flashcardo-schema');
    await db.open();
    expect(db.verno).toBe(5);
    expect(db.tables.map((t) => t.name).sort()).toEqual([
      'events',
      'grammarPoints',
      'items',
      'local',
      'meta',
      'packFile',
      'readings',
    ]);
    expect(db.grammarPoints.schema.primKey.keyPath).toBe('id');
    expect(db.readings.schema.primKey.keyPath).toBe('id');
    expect(db.readings.schema.indexes.map((i) => i.name)).toEqual(['order']);
    expect(db.packFile.schema.primKey.keyPath).toBe('key');
    expect(db.events.schema.primKey.keyPath).toBe('id');
    expect(db.events.schema.indexes.map((i) => i.name)).toEqual(['ts']);
    expect(db.local.schema.primKey.keyPath).toBe('key');
    expect(db.meta.schema.primKey.keyPath).toBe('key');
    expect(db.items.schema.primKey.keyPath).toBe('id');
    expect(db.items.schema.indexes.map((i) => i.name).sort()).toEqual([
      '[category+lesson]',
      '[category+order]',
      'category',
    ]);
    expect(new FlashcardoDb().name).toBe('flashcardo');
  });
});
