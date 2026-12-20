import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { ProgressEvent } from '../../../src/domain/events';
import type { Item } from '../../../src/domain/items';
import { isLearned, projectProgress, recentlyAskedItems, scoreOf } from '../../../src/domain/progress';
import { newUnlocks, readingStates, readingSummary, type ReadingRef } from '../../../src/domain/reading';
import { kanjiItem, wordItem } from '../../support/make-items';

const KANJI = [kanjiItem('一', { lesson: 3 }), kanjiItem('二', { lesson: 4 })];
const WORDS = [wordItem('ゼロ', 'ぜろ', { lesson: 0 }), wordItem('いち', 'いち', { lesson: 1 })];
const ITEMS: Item[] = [...KANA_ITEMS, ...KANJI, ...WORDS];
const READINGS: ReadingRef[] = [
  { id: 'reading:1-a', lesson: 1, order: 0 },
  { id: 'reading:3-b', lesson: 3, order: 1 },
  { id: 'reading:4-c', lesson: 4, order: 2 },
];

let n = 0;
const base = (ts: number) => ({ id: `e${String(++n).padStart(4, '0')}`, ts, device: 'pc' });
const learned = (itemIds: readonly string[], ts = 100): ProgressEvent => ({
  ...base(ts),
  kind: 'learned',
  sessionId: 'learn',
  itemIds,
});
const attempt = (readingId: string, correct: number, counted: number, ts: number): ProgressEvent => ({
  ...base(ts),
  kind: 'readingAttempt',
  readingId,
  correct,
  counted,
});
const unlocked = (readingIds: readonly string[], ts = 50): ProgressEvent => ({
  ...base(ts),
  kind: 'readingUnlocked',
  readingIds,
});

// A `learned` event counts only inside a known session (ADR-011).
const LEARN_SESSION: ProgressEvent = {
  id: 'e0000',
  ts: 1,
  device: 'pc',
  kind: 'sessionStarted',
  sessionId: 'learn',
  category: 'kana',
  mode: 'learn',
};

function states(events: readonly ProgressEvent[], items: readonly Item[] = ITEMS) {
  const progress = projectProgress([LEARN_SESSION, ...events]);
  return readingStates(READINGS, items, events, (id) => isLearned(progress, id));
}

const KANA_AND_L1 = [...KANA_ITEMS.map((k) => k.id), WORDS[1]?.id ?? ''];

describe('reading progress', () => {
  it('R39: the readings of lesson N unlock when every kana and every Kanjis and Lessons item of lessons 1 to N is learned', () => {
    expect(states([]).map((s) => s.state)).toEqual(['locked', 'locked', 'locked']);
    expect(states([])[0]).toEqual({ id: 'reading:1-a', state: 'locked', left: { kana: 228, kanji: 0, lesson: 1 } });
    // Lesson-0 items are not needed.
    expect(states([learned(KANA_AND_L1)]).map((s) => s.state)).toEqual(['new', 'locked', 'locked']);
    expect(states([learned([...KANA_AND_L1, 'kanji:一'])]).map((s) => s.state)).toEqual(['new', 'new', 'locked']);
  });

  it('R39: an unlocked reading stays unlocked when a new pack adds items to its lessons', () => {
    const more = [...ITEMS, wordItem('あたらしい', 'あたらしい', { lesson: 1 })];
    const events = [learned(KANA_AND_L1)];
    expect(states(events, more)[0]?.state).toBe('locked');
    // A recorded unlock, or a finished attempt, keeps it open.
    expect(states([...events, unlocked(['reading:1-a'])], more)[0]?.state).toBe('new');
    expect(states([...events, attempt('reading:1-a', 1, 2, 300)], more)[0]).toMatchObject({ state: 'done' });
  });

  it('R39: new unlocks are the unlocked readings that no event recorded yet', () => {
    const events = [learned([...KANA_AND_L1, 'kanji:一'])];
    expect(newUnlocks(states(events), events)).toEqual(['reading:1-a', 'reading:3-b']);
    const recorded = [...events, unlocked(['reading:1-a'])];
    expect(newUnlocks(states(recorded), recorded)).toEqual(['reading:3-b']);
    const tried = [...events, attempt('reading:3-b', 0, 1, 400)];
    expect(newUnlocks(states(tried), tried)).toEqual(['reading:1-a']);
  });

  it('R42: a reading is known when its latest finished attempt is at least 80 %', () => {
    const events = [
      learned(KANA_AND_L1),
      attempt('reading:1-a', 9, 10, 500),
      attempt('reading:1-a', 7, 9, 600), // 77.7 % → 77, the latest
    ];
    expect(states(events)[0]).toEqual({ id: 'reading:1-a', state: 'done', percent: 77, known: false, at: 600 });
    const again = [...events, attempt('reading:1-a', 4, 5, 700)];
    expect(states(again)[0]).toEqual({ id: 'reading:1-a', state: 'done', percent: 80, known: true, at: 700 });
    // The latest by time wins, not the order in the log.
    const shuffled = [again[3], again[0], again[2], again[1]].filter((e): e is ProgressEvent => e !== undefined);
    expect(states(shuffled)[0]).toMatchObject({ percent: 80 });
    // Nothing counted reads as 100 %.
    expect(states([learned(KANA_AND_L1), attempt('reading:1-a', 0, 0, 800)])[0]).toMatchObject({ percent: 100 });
  });

  it('R42: the summary gives known / total, the next new reading, the next locked one and the done list', () => {
    const none = readingSummary(states([]));
    expect(none).toMatchObject({ known: 0, total: 3, lastActivity: null, next: null, done: [] });
    expect(none.nextLocked).toMatchObject({ id: 'reading:1-a', state: 'locked' });
    const events = [learned([...KANA_AND_L1, 'kanji:一']), attempt('reading:1-a', 5, 5, 900)];
    const summary = readingSummary(states(events));
    expect(summary).toMatchObject({ known: 1, total: 3, lastActivity: 900 });
    expect(summary.next).toEqual({ id: 'reading:3-b', state: 'new' });
    expect(summary.nextLocked).toMatchObject({ id: 'reading:4-c' });
    expect(summary.done.map((d) => d.id)).toEqual(['reading:1-a']);
  });

  it('R42: readings never change an item score or the spacing sessions (R44)', () => {
    const quiz: ProgressEvent[] = [
      { ...base(10), kind: 'sessionStarted', sessionId: 'q1', category: 'kana', mode: 'quiz' },
      { ...base(11), kind: 'answer', sessionId: 'q1', itemId: 'kana:あ', outcome: 'correct' },
    ];
    const before = projectProgress(quiz);
    const after = projectProgress([...quiz, unlocked(['reading:1-a'], 12), attempt('reading:1-a', 0, 3, 13)]);
    expect(scoreOf(after, 'kana:あ')).toBe(scoreOf(before, 'kana:あ'));
    expect(after.sessions).toEqual(before.sessions);
    expect(recentlyAskedItems(after, 'kana')).toEqual(recentlyAskedItems(before, 'kana'));
  });

  it('R3: the Reading last activity is the latest finished attempt', () => {
    expect(projectProgress([unlocked(['reading:1-a'], 5)]).lastActivity.get('reading')).toBeUndefined();
    const progress = projectProgress([attempt('reading:1-a', 1, 1, 30), attempt('reading:3-b', 1, 1, 20)]);
    expect(progress.lastActivity.get('reading')).toBe(30);
  });
});
