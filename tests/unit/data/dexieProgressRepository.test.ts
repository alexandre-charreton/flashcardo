import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { FlashcardoDb } from '../../../src/data/db';
import { SAVED_BEFORE_SYNC } from '../../../src/data/settingsRow';
import { createDexieProgressRepository } from '../../../src/data/dexieProgressRepository';
import { createDexieRepository } from '../../../src/data/dexieRepository';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { makeSyntheticPack } from '../../support/make-pack';

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');

describe('Dexie progress repository', () => {
  it('R44: the device id and the events survive reopening the database', async () => {
    const first = new FlashcardoDb('flashcardo-progress-reopen');
    const repo = createDexieProgressRepository(first, () => 'device-1');
    const id = await repo.deviceId();
    await repo.appendEvent({
      kind: 'sessionStarted',
      id: 'e1',
      ts: 1,
      device: id,
      sessionId: 's1',
      category: 'kana',
      mode: 'learn',
    });
    first.close();
    const again = createDexieProgressRepository(new FlashcardoDb('flashcardo-progress-reopen'), () => 'device-2');
    expect(await again.deviceId()).toBe('device-1');
    expect(await again.listEvents()).toHaveLength(1);
  });

  it('R47: a stored settings row that is no longer valid reads as the defaults', async () => {
    const db = new FlashcardoDb('flashcardo-progress-bad-settings');
    await db.local.put({ key: 'settings', value: { ...DEFAULT_SETTINGS, t10Seconds: 99 } });
    expect(await createDexieProgressRepository(db, () => 'x').getSettings()).toEqual(DEFAULT_SETTINGS);
    // A row of the wrong shape (e.g. written by a later version) also reads as the defaults. The cast is the point.
    await db.local.put({ key: 'settings', value: 'nonsense' } as unknown as {
      key: 'settings';
      value: typeof DEFAULT_SETTINGS;
    });
    expect(await createDexieProgressRepository(db, () => 'x').getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('R24: a version 1 database keeps its pack and items after the upgrade', async () => {
    const name = 'flashcardo-upgrade';
    const v1 = new Dexie(name);
    v1.version(1).stores({ meta: 'key', items: 'id, category, [category+order], [category+lesson]' });
    const pack = makeSyntheticPack();
    await v1.table('items').bulkPut([...pack.kanji, ...pack.lessons]);
    await v1.table('meta').put({
      key: 'pack',
      packId: pack.packId,
      schemaVersion: 1,
      builtAt: pack.builtAt,
      importedAt: 'x',
      counts: pack.counts,
      kanjiCount: 3,
      lessonCount: 6,
    });
    v1.close();
    const db = new FlashcardoDb(name);
    await db.open();
    expect(db.verno).toBe(5);
    expect(await createDexieRepository(db, clock).countItems('lesson')).toBe(8);
    expect((await createDexieRepository(db, clock).getPackInfo())?.packId).toBe(pack.packId);
    expect(await createDexieProgressRepository(db, () => 'd').listEvents()).toEqual([]);
  });

  it('R46: custom settings stored before Phase 5 read as saved before sync, so they are sent to other devices', async () => {
    const db = new FlashcardoDb('flashcardo-progress-old-settings');
    const old = { ...DEFAULT_SETTINGS, learnSize: 9 };
    await db.local.put({ key: 'settings', value: old });
    expect(await createDexieProgressRepository(db, () => 'x').getSettingsRecord()).toEqual({
      settings: old,
      savedAt: SAVED_BEFORE_SYNC,
    });
    expect(SAVED_BEFORE_SYNC).toBeGreaterThan(0);
  });

  it('D3: a version 2 database keeps its pack, items, events and settings after the version 3 upgrade', async () => {
    const name = 'flashcardo-upgrade-v2';
    const v2 = new Dexie(name);
    v2.version(1).stores({ meta: 'key', items: 'id, category, [category+order], [category+lesson]' });
    v2.version(2).stores({ events: 'id, ts', local: 'key' });
    const pack = makeSyntheticPack();
    await v2.table('items').bulkPut([...pack.kanji, ...pack.lessons]);
    await v2.table('meta').put({
      key: 'pack',
      packId: pack.packId,
      schemaVersion: 1,
      builtAt: pack.builtAt,
      importedAt: 'x',
      counts: pack.counts,
      kanjiCount: 3,
      lessonCount: 6,
    });
    const event = {
      kind: 'sessionStarted',
      id: 'e1',
      ts: 1,
      device: 'd',
      sessionId: 's1',
      category: 'kana',
      mode: 'learn',
    };
    await v2.table('events').put(event);
    await v2.table('local').bulkPut([
      { key: 'device', value: 'd' },
      { key: 'settings', value: { ...DEFAULT_SETTINGS, quizSize: 30 } },
    ]);
    v2.close();
    const db = new FlashcardoDb(name);
    await db.open();
    expect(db.verno).toBe(5);
    const content = createDexieRepository(db, clock);
    expect((await content.getPackInfo())?.packId).toBe(pack.packId);
    expect(await content.countItems('kanji')).toBe(3);
    expect(await content.getPackText()).toBeNull();
    const progress = createDexieProgressRepository(db, () => 'other');
    expect(await progress.listEvents()).toEqual([event]);
    expect(await progress.deviceId()).toBe('d');
    // Settings saved before sync existed take part in newest-wins, older than any save that has a time (ADR-016 §4).
    expect(await progress.getSettingsRecord()).toEqual({
      settings: { ...DEFAULT_SETTINGS, quizSize: 30 },
      savedAt: SAVED_BEFORE_SYNC,
    });
  });

  it('R38, R52: a version 3 database keeps its pack after the upgrades, with no readings or grammar points', async () => {
    const name = 'flashcardo-upgrade-v3';
    const v3 = new Dexie(name);
    v3.version(3).stores({
      meta: 'key',
      items: 'id, category, [category+order], [category+lesson]',
      events: 'id, ts',
      local: 'key',
      packFile: 'key',
    });
    const pack = makeSyntheticPack();
    await v3.table('items').bulkPut([...pack.kanji, ...pack.lessons]);
    await v3.table('meta').put({
      key: 'pack',
      packId: pack.packId,
      schemaVersion: 1,
      builtAt: pack.builtAt,
      importedAt: 'x',
      counts: pack.counts,
      kanjiCount: 3,
      lessonCount: 6,
    });
    v3.close();
    const db = new FlashcardoDb(name);
    await db.open();
    expect(db.verno).toBe(5);
    const content = createDexieRepository(db, clock);
    expect(await content.getPackInfo()).toMatchObject({ packId: pack.packId, readingCount: 0, grammarCount: 0 });
    expect(await content.getGrammarPoint('l4-p1')).toBeNull();
    expect(await content.listReadings()).toEqual([]);
    expect(await content.countItems('kanji')).toBe(3);
  });
});
