import { describe, expect, it } from 'vitest';
import { parseEvent } from '../../../src/sync/eventSchema';

const started = {
  kind: 'sessionStarted',
  id: 'e1',
  ts: 1000,
  device: 'pc',
  sessionId: 's1',
  category: 'kana',
  mode: 'quiz',
} as const;
const answer = {
  kind: 'answer',
  id: 'e2',
  ts: 2000,
  device: 'pc',
  sessionId: 's1',
  itemId: 'kana:あ',
  outcome: 'timeout',
};
const learned = { kind: 'learned', id: 'e3', ts: 3000, device: 'pc', sessionId: 's1', itemIds: ['kana:あ', 'kana:い'] };

describe('parseEvent', () => {
  it('D3: parseEvent accepts the three event kinds and refuses unknown kinds, categories, outcomes and non-finite times', () => {
    expect(parseEvent(started)).toEqual(started);
    expect(parseEvent(answer)).toEqual(answer);
    expect(parseEvent(learned)).toEqual(learned);
    expect(parseEvent({ ...started, extra: 'dropped' })).toEqual(started);
    for (const bad of [
      { ...started, kind: 'reset' },
      { ...started, category: 'grammar' },
      { ...started, mode: 'exam' },
      { ...answer, outcome: 'maybe' },
      { ...started, ts: Number.POSITIVE_INFINITY },
      { ...started, ts: -1 },
      { ...started, ts: 1.5 },
      { ...started, id: '' },
      { ...started, id: 'x'.repeat(201) },
      { ...started, device: 7 },
      { ...learned, itemIds: Array.from({ length: 1001 }, (_, i) => `kana:${String(i)}`) },
      { ...learned, itemIds: 'kana:あ' },
      null,
      'event',
      [],
    ]) {
      expect(parseEvent(bad), JSON.stringify(bad)?.slice(0, 80)).toBeNull();
    }
  });

  it('D3: an answer event with a cue passes the sync schema; a bad cue is refused', () => {
    const graded = { ...answer, itemId: 'lesson:gr:4-grammar-1', outcome: 'correct', cue: 3 };
    expect(parseEvent(graded)).toEqual(graded);
    expect(parseEvent({ ...graded, cue: 0 })).toEqual({ ...graded, cue: 0 });
    for (const cue of [-1, 1.5, '2', Number.NaN, 1000]) {
      expect(parseEvent({ ...graded, cue }), String(cue)).toBeNull();
    }
  });

  it('D3: reading events pass the sync schema; damaged ones are refused', () => {
    const unlocked = { kind: 'readingUnlocked', id: 'r1', ts: 10, device: 'pc', readingIds: ['reading:1-literacy-7'] };
    const attempt = {
      kind: 'readingAttempt',
      id: 'r2',
      ts: 20,
      device: 'pc',
      readingId: 'reading:1-literacy-7',
      correct: 3,
      counted: 4,
    };
    expect(parseEvent(unlocked)).toEqual(unlocked);
    expect(parseEvent(attempt)).toEqual(attempt);
    expect(parseEvent({ ...attempt, correct: 0, counted: 0 })).toEqual({ ...attempt, correct: 0, counted: 0 });
    for (const bad of [
      { ...unlocked, readingIds: [] },
      { ...unlocked, readingIds: [''] },
      { ...attempt, correct: 5 },
      { ...attempt, correct: -1 },
      { ...attempt, counted: 1.5 },
      { ...attempt, readingId: '' },
    ]) {
      expect(parseEvent(bad)).toBeNull();
    }
  });

  it('R53, D3: parseEvent accepts a score set by hand and refuses scores outside 0..10', () => {
    const set = { kind: 'scoreSet', id: 'e9', ts: 5, device: 'pc', itemIds: ['kana:あ'], score: 10 };
    expect(parseEvent(set)).toEqual(set);
    expect(parseEvent({ ...set, score: null })).toEqual({ ...set, score: null });
    expect(parseEvent({ ...set, score: 0 })).toEqual({ ...set, score: 0 });
    for (const bad of [
      { ...set, score: 11 },
      { ...set, score: -1 },
      { ...set, score: 2.5 },
      { ...set, score: undefined },
      { ...set, itemIds: [] },
      { ...set, itemIds: Array.from({ length: 1001 }, (_, i) => `kana:${String(i)}`) },
    ])
      expect(parseEvent(bad), JSON.stringify(bad).slice(0, 80)).toBeNull();
  });
});
