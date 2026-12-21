import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import { isLearned, projectProgress, scoreOf } from '../../../src/domain/progress';
import { changeScores } from '../../../src/ui/scores/changeScores';
import { createFakeSync } from '../../support/fake-sync';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { counterIds, fixedClock, TEST_NOW } from '../../support/study-services';

const PACK = makeSyntheticPack();
/** Everything the readings of lessons 1 to 3 need (R39). */
const NEEDED = [...KANA_ITEMS, ...PACK.kanji, ...PACK.lessons].filter((i) => (i.lesson ?? 0) <= 3).map((i) => i.id);

function setup() {
  const progress = createMemoryProgressRepository(() => 'pc');
  return {
    repository: createMemoryRepository(() => new Date(TEST_NOW), PACK),
    progress,
    clock: fixedClock(),
    newId: counterIds('e'),
    sync: createFakeSync(),
  };
}

describe('changeScores', () => {
  it('R53, D3: stores the change as one event of this device and asks for a sync', async () => {
    const services = setup();
    await changeScores(services, ['kana:あ', 'kana:い'], 6);
    expect(services.progress.stored()).toEqual([
      { id: 'e-1', ts: TEST_NOW, device: 'pc', kind: 'scoreSet', itemIds: ['kana:あ', 'kana:い'], score: 6 },
    ]);
    expect(services.sync.calls).toEqual(['requestSync']);
  });

  it('R53: a change of more than 1,000 items is stored as several events at once', async () => {
    const services = setup();
    const writes: number[] = [];
    const store = services.progress.appendEvents.bind(services.progress);
    services.progress.appendEvents = (events) => {
      writes.push(events.length);
      return store(events);
    };
    const ids = Array.from({ length: 2023 }, (_, i) => `lesson:${String(i)}`);
    await changeScores(services, ids, 10);
    expect(writes).toEqual([3]);
    const progress = projectProgress(services.progress.stored());
    expect(ids.every((id) => scoreOf(progress, id) === 10 && isLearned(progress, id))).toBe(true);
  });

  it('R53, R39: marking the last missing items as learned unlocks the reading, and it stays unlocked after a reset', async () => {
    const services = setup();
    await changeScores(services, NEEDED, 5);
    const unlocks = () => services.progress.stored().filter((e) => e.kind === 'readingUnlocked');
    expect(unlocks().flatMap((e) => e.readingIds)).toContain('reading:3-literacy-10');
    const count = unlocks().length;
    await changeScores(services, NEEDED, null);
    expect(unlocks()).toHaveLength(count);
    expect(isLearned(projectProgress(services.progress.stored()), 'kana:あ')).toBe(false);
  });

  it('R53, R39: a reading that is open but not recorded yet is recorded before a reset can lock it', async () => {
    const services = setup();
    await services.progress.appendEvent({
      id: 'x',
      ts: 1,
      device: 'phone',
      kind: 'scoreSet',
      itemIds: NEEDED,
      score: 5,
    });
    await changeScores(services, ['kana:あ'], null);
    const named = services.progress.stored().flatMap((e) => (e.kind === 'readingUnlocked' ? e.readingIds : []));
    expect(named).toContain('reading:3-literacy-10');
  });

  it('R53: a failed write rejects and asks for no sync', async () => {
    const services = setup();
    services.progress.appendEvents = () => Promise.reject(new Error('disk full'));
    await expect(changeScores(services, ['kana:あ'], 6)).rejects.toThrow('disk full');
    expect(services.sync.calls).toEqual([]);
  });

  it('R53, R39: a reset is refused when the open readings cannot be recorded first', async () => {
    const services = setup();
    await services.progress.appendEvent({
      id: 'x',
      ts: 1,
      device: 'phone',
      kind: 'scoreSet',
      itemIds: NEEDED,
      score: 5,
    });
    services.progress.appendEvent = () => Promise.reject(new Error('disk full'));
    await expect(changeScores(services, ['kana:あ'], null)).rejects.toThrow('disk full');
    expect(isLearned(projectProgress(services.progress.stored()), 'kana:あ')).toBe(true);
  });

  it('R53, R39: a new score is kept when the readings it unlocks cannot be recorded', async () => {
    const services = setup();
    services.progress.appendEvent = () => Promise.reject(new Error('disk full'));
    await changeScores(services, NEEDED, 5);
    expect(scoreOf(projectProgress(services.progress.stored()), 'kana:あ')).toBe(5);
    expect(services.sync.calls).toEqual(['requestSync']);
  });

  it('R53: a change counts even after events of the item from a device whose clock is ahead, and in the same millisecond', async () => {
    const services = setup();
    const ahead = TEST_NOW + 300_000;
    await services.progress.appendEvents([
      {
        id: 'a',
        ts: ahead - 1,
        device: 'phone',
        kind: 'sessionStarted',
        sessionId: 's',
        category: 'kana',
        mode: 'learn',
      },
      { id: 'z', ts: ahead, device: 'phone', kind: 'learned', sessionId: 's', itemIds: ['kana:あ'] },
    ]);
    await changeScores(services, ['kana:あ'], null);
    expect(isLearned(projectProgress(services.progress.stored()), 'kana:あ')).toBe(false);
    // Another item keeps the time of this device.
    await changeScores(services, ['kana:い'], 3);
    expect(services.progress.stored().at(-1)?.ts).toBe(TEST_NOW);
    services.newId = () => 'a-sorts-first';
    await changeScores(services, ['kana:い'], 4);
    expect(scoreOf(projectProgress(services.progress.stored()), 'kana:い')).toBe(4);
  });
});
