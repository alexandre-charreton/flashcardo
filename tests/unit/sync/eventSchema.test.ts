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
});
