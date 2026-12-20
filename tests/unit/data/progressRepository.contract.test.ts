import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FlashcardoDb } from '../../../src/data/db';
import { createDexieProgressRepository } from '../../../src/data/dexieProgressRepository';
import type { ProgressRepository } from '../../../src/data/progressRepository';
import type { ProgressEvent } from '../../../src/domain/events';
import { DEFAULT_SETTINGS, type EngineSettings } from '../../../src/domain/settings';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';

let dbCount = 0;
const uniqueName = (): string => `flashcardo-progress-${++dbCount}`;
const counter = (): (() => string) => {
  let n = 0;
  return () => `id-${++n}`;
};
const byId = (events: readonly ProgressEvent[]): ProgressEvent[] =>
  [...events].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const SAVED: EngineSettings = {
  learnSize: 8,
  reviseSize: 30,
  quizSize: 10,
  t0Seconds: 20,
  t10Seconds: 6,
  learnFrom: { kanji: 5, lesson: null },
};

describe.each<[string, (newId: () => string) => ProgressRepository]>([
  ['dexie', (newId) => createDexieProgressRepository(new FlashcardoDb(uniqueName()), newId)],
  ['memory', (newId) => createMemoryProgressRepository(newId)],
])('ProgressRepository (%s)', (_name, make) => {
  it('R44: every appended event is listed again, so a session left early keeps its answers', async () => {
    const repo = make(counter());
    expect(await repo.listEvents()).toEqual([]);
    const log = new EventLog();
    const s = log.start('kana', 'quiz');
    log.answer(s, 'kana:あ', 'correct').answer(s, 'kana:い', 'timeout');
    for (const event of log.events) await repo.appendEvent(event);
    expect(byId(await repo.listEvents())).toEqual(byId(log.events));
  });

  it('R44: appending an event whose id is already stored changes nothing', async () => {
    const repo = make(counter());
    const log = new EventLog();
    const s = log.start('kana', 'revise');
    log.answer(s, 'kana:あ', 'wrong');
    for (const event of log.events) await repo.appendEvent(event);
    const [first] = log.events;
    if (!first) throw new Error('fixture');
    await repo.appendEvent(first);
    expect(await repo.listEvents()).toHaveLength(2);
  });

  it('R46, R47, R48: settings are the defaults until saved, then the saved ones', async () => {
    const repo = make(counter());
    expect(await repo.getSettings()).toEqual(DEFAULT_SETTINGS);
    await repo.saveSettings(SAVED, 1000);
    expect(await repo.getSettings()).toEqual(SAVED);
  });

  it('R46: settings outside the limits are refused and the stored ones stay', async () => {
    const repo = make(counter());
    await repo.saveSettings(SAVED, 1000);
    await expect(repo.saveSettings({ ...SAVED, learnSize: 21 }, 2000)).rejects.toThrow(
      'Invalid settings: Learning size must be a whole number from 1 to 20.',
    );
    expect(await repo.getSettingsRecord()).toEqual({ settings: SAVED, savedAt: 1000 });
  });

  it('D3: appendEvents stores many events at once, and ids already stored change nothing', async () => {
    const repo = make(counter());
    const log = new EventLog();
    const s = log.start('kana', 'quiz');
    log.answer(s, 'kana:あ', 'correct').answer(s, 'kana:い', 'wrong');
    const [first] = log.events;
    if (!first) throw new Error('fixture');
    await repo.appendEvent(first);
    await repo.appendEvents([{ ...first, ts: 999 }, ...log.events.slice(1)]);
    expect(byId(await repo.listEvents())).toEqual(byId(log.events));
    await repo.appendEvents([]);
    expect(await repo.listEvents()).toHaveLength(3);
  });

  it('R46: settings saved with a time read back with that time; never-saved settings read as the defaults at time 0', async () => {
    const repo = make(counter());
    expect(await repo.getSettingsRecord()).toEqual({ settings: DEFAULT_SETTINGS, savedAt: 0 });
    await repo.saveSettings(SAVED, 1234);
    expect(await repo.getSettingsRecord()).toEqual({ settings: SAVED, savedAt: 1234 });
    await repo.saveSettings(DEFAULT_SETTINGS, 5678);
    expect(await repo.getSettingsRecord()).toEqual({ settings: DEFAULT_SETTINGS, savedAt: 5678 });
  });

  it('R44: the device id is made once and stays the same', async () => {
    const repo = make(counter());
    const [a, b] = await Promise.all([repo.deviceId(), repo.deviceId()]);
    expect(a).toBe('id-1');
    expect(b).toBe('id-1');
    expect(await repo.deviceId()).toBe('id-1');
  });
});
