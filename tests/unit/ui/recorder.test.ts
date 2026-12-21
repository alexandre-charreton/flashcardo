import { describe, expect, it } from 'vitest';
import type { ProgressRepository } from '../../../src/data/progressRepository';
import type { ProgressEvent } from '../../../src/domain/events';
import { scoreOf } from '../../../src/domain/progress';
import { createSessionRecorder } from '../../../src/ui/study/recorder';
import { studyDataOf } from '../../../src/ui/study/useStudyData';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { counterIds, fixedClock } from '../../support/study-services';

/** A progress store whose writes wait until `release` is called, and whose first `failFirst` writes reject. */
function gatedProgress(failFirst = 0) {
  const inner = createMemoryProgressRepository(counterIds('dev'));
  const writes: string[] = [];
  let open: () => void = () => undefined;
  let gate = new Promise<void>((resolve) => (open = resolve));
  let failures = failFirst;
  const progress: ProgressRepository = {
    ...inner,
    async appendEvent(event) {
      await gate;
      if (failures > 0) {
        failures -= 1;
        throw new Error('disk busy');
      }
      writes.push(event.kind);
      await inner.appendEvent(event);
    },
  };
  return {
    progress,
    writes,
    release() {
      open();
      gate = Promise.resolve();
    },
  };
}

describe('session recorder', () => {
  it('R44: the recorder hands each event to onEvent at once, before its write has settled', () => {
    const store = gatedProgress();
    const seen: ProgressEvent[] = [];
    const recorder = createSessionRecorder(
      {
        progress: store.progress,
        clock: fixedClock(),
        newId: counterIds('e'),
        device: 'pc',
        onEvent: (e) => seen.push(e),
      },
      'kana',
      'quiz',
    );
    void recorder.start();
    void recorder.answer('kana:あ', 'correct');
    expect(seen.map((e) => e.kind)).toEqual(['sessionStarted', 'answer']);
    expect(store.writes).toEqual([]);
  });

  it('R44: an answer is stored after its session start; a failed start write is tried again before the next write', async () => {
    const store = gatedProgress(1);
    const recorder = createSessionRecorder(
      { progress: store.progress, clock: fixedClock(), newId: counterIds('e'), device: 'pc' },
      'kana',
      'quiz',
    );
    const started = recorder.start();
    const answered = recorder.answer('kana:あ', 'correct');
    store.release();
    await expect(started).rejects.toThrow('disk busy');
    await answered;
    expect(store.writes).toEqual(['sessionStarted', 'answer']);
    const events = await store.progress.listEvents();
    expect(studyDataOf(events).progress.items.get('kana:あ')?.score).toBe(1);
  });

  it('R44: when the session start cannot be stored, its answers are not stored and their writes reject', async () => {
    const store = gatedProgress(2);
    const recorder = createSessionRecorder(
      { progress: store.progress, clock: fixedClock(), newId: counterIds('e'), device: 'pc' },
      'kana',
      'quiz',
    );
    const started = recorder.start();
    const answered = recorder.answer('kana:あ', 'correct');
    store.release();
    await expect(started).rejects.toThrow('disk busy');
    await expect(answered).rejects.toThrow('disk busy');
    expect(store.writes).toEqual([]);
  });

  it('R30: a grammar answer stores the cue that was asked; other answers have none', async () => {
    const progress = createMemoryProgressRepository(counterIds('dev'));
    const recorder = createSessionRecorder(
      { progress, clock: fixedClock(5000), newId: counterIds('e'), device: 'pc-1' },
      'lesson',
      'quiz',
    );
    await recorder.start();
    const grammar = await recorder.answer('lesson:gr:4-grammar-1', 'correct', 2);
    const word = await recorder.answer('lesson:deck:1', 'correct');
    expect(grammar.cue).toBe(2);
    expect('cue' in word).toBe(false);
    expect((await progress.listEvents()).filter((e) => e.kind === 'answer')).toEqual([grammar, word]);
  });

  it('R44: the recorder stores a session start, each answer and the learned items as events of one session', async () => {
    const progress = createMemoryProgressRepository(counterIds('dev'));
    const clock = fixedClock(5000);
    const recorder = createSessionRecorder(
      { progress, clock, newId: counterIds('e'), device: 'pc-1' },
      'kana',
      'learn',
    );
    expect(recorder.sessionId).toBe('e-1');
    const started = await recorder.start();
    clock.set(6000);
    const answered = await recorder.answer('kana:あ', 'wrong');
    clock.set(7000);
    const learned = await recorder.learned(['kana:あ']);
    expect(started).toEqual({
      kind: 'sessionStarted',
      id: 'e-2',
      ts: 5000,
      device: 'pc-1',
      sessionId: 'e-1',
      category: 'kana',
      mode: 'learn',
    });
    expect(answered).toEqual({
      kind: 'answer',
      id: 'e-3',
      ts: 6000,
      device: 'pc-1',
      sessionId: 'e-1',
      itemId: 'kana:あ',
      outcome: 'wrong',
    });
    expect(learned).toEqual({
      kind: 'learned',
      id: 'e-4',
      ts: 7000,
      device: 'pc-1',
      sessionId: 'e-1',
      itemIds: ['kana:あ'],
    });
    expect(await progress.listEvents()).toEqual([started, answered, learned]);
  });

  it('R43: a learned event recorded by the recorder gives the items score 0', async () => {
    const progress = createMemoryProgressRepository(counterIds('dev'));
    const recorder = createSessionRecorder(
      { progress, clock: fixedClock(), newId: counterIds('e'), device: 'pc' },
      'kanji',
      'learn',
    );
    await recorder.start();
    await recorder.learned(['kanji:山']);
    const data = studyDataOf(await progress.listEvents());
    expect(data.progress.items.get('kanji:山')?.learnedAt).not.toBeNull();
    expect(scoreOf(data.progress, 'kanji:山')).toBe(0);
  });

  it('R36: the learned-kanji predicate is true only for kanji learned in Kanjis', () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:山']);
    const { isKanjiLearned } = studyDataOf(log.events);
    expect(isKanjiLearned('山')).toBe(true);
    expect(isKanjiLearned('川')).toBe(false);
  });
});
