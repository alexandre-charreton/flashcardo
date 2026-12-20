import { describe, expect, it } from 'vitest';
import { scoreOf } from '../../../src/domain/progress';
import { createSessionRecorder } from '../../../src/ui/study/recorder';
import { studyDataOf } from '../../../src/ui/study/useStudyData';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { counterIds, fixedClock } from '../../support/study-services';

describe('session recorder', () => {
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
