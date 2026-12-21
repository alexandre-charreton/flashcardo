import { describe, expect, it } from 'vitest';
import { compareEvents, type ProgressEvent } from '../../../src/domain/events';
import { categoryStatus, isLearned, projectProgress, recentlyAskedItems, scoreOf } from '../../../src/domain/progress';
import { seededRng, shuffle } from '../../../src/domain/random';
import { EventLog } from '../../support/make-events';

const K1 = 'kanji:山';
const K2 = 'kanji:川';
const K3 = 'kanji:田';

describe('progress', () => {
  it('R13: revision and learning-check answers do not change the score', () => {
    const log = new EventLog();
    const s = log.learn('kanji', [K1]);
    log.answer(s, K1, 'wrong');
    log.practice('kanji', 'revise', [[K1, 'wrong']]);
    log.practice('kanji', 'revise', [[K1, 'timeout']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(0);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'revise', [[K1, 'correct']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(1);
  });

  it('R14: quiz answers add 1 for correct and remove 2 for wrong', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(3);
    log.practice('kanji', 'quiz', [[K1, 'wrong']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(1);
  });

  it('R15: a quiz time-out removes 2 points', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'quiz', [[K1, 'timeout']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(0);
  });

  it('R16: the replayed score is clamped to 0..10', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    log.practice('kanji', 'quiz', [[K1, 'wrong']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(0);
    for (let i = 0; i < 12; i++) log.practice('kanji', 'quiz', [[K1, 'correct']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(10);
    log.practice('kanji', 'quiz', [[K1, 'wrong']]);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(8);
  });

  it('R43: an item becomes learned with score 0 at its learned event, and a second learned event changes nothing', () => {
    const log = new EventLog();
    const s = log.start('kanji', 'learn');
    log.answer(s, K1, 'correct');
    expect(isLearned(projectProgress(log.events), K1)).toBe(false);
    log.learned(s, [K1]);
    const learnedAt = log.ts;
    let progress = projectProgress(log.events);
    expect(isLearned(progress, K1)).toBe(true);
    expect(progress.items.get(K1)).toEqual({ score: 0, learnedAt, lastAskedAt: learnedAt - 1000 });
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.learn('kanji', [K1]);
    progress = projectProgress(log.events);
    expect(progress.items.get(K1)?.learnedAt).toBe(learnedAt);
    expect(scoreOf(progress, K1)).toBe(1);
    expect(scoreOf(progress, 'kanji:none')).toBe(0);
    expect(isLearned(progress, 'kanji:none')).toBe(false);
  });

  it('R2: the category status counts known and learned items out of the category total', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2]);
    for (let i = 0; i < 8; i++) log.practice('kanji', 'quiz', [[K1, 'correct']]);
    expect(categoryStatus(projectProgress(log.events), [K1, K2, K3])).toEqual({ known: 1, learned: 2, total: 3 });
  });

  it('R4: known means learned with score 8 or more', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    for (let i = 0; i < 7; i++) log.practice('kanji', 'quiz', [[K1, 'correct']]);
    expect(categoryStatus(projectProgress(log.events), [K1]).known).toBe(0);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    expect(categoryStatus(projectProgress(log.events), [K1]).known).toBe(1);
    // A quiz answer for an item never learned gives it a score but not "known".
    const stray = new EventLog();
    for (let i = 0; i < 9; i++) stray.practice('kanji', 'quiz', [[K2, 'correct']]);
    expect(categoryStatus(projectProgress(stray.events), [K2])).toEqual({ known: 0, learned: 0, total: 1 });
  });

  it('R3: the last activity of a category is the time of its latest session event', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    const kanjiTime = log.ts;
    log.practice('kana', 'quiz', [['kana:あ', 'wrong']]);
    const kanaTime = log.ts;
    const progress = projectProgress(log.events);
    expect(progress.lastActivity.get('kanji')).toBe(kanjiTime);
    expect(progress.lastActivity.get('kana')).toBe(kanaTime);
    expect(progress.lastActivity.has('lesson')).toBe(false);
  });

  it('R3: a session left before its first answer is no activity', () => {
    const log = new EventLog();
    log.start('lesson', 'quiz');
    expect(projectProgress(log.events).lastActivity.has('lesson')).toBe(false);
    log.practice('kana', 'revise', [['kana:あ', 'correct']]);
    const answered = log.ts;
    log.start('kana', 'learn');
    expect(projectProgress(log.events).lastActivity.get('kana')).toBe(answered);
  });

  it('R44: the items asked in the last 4 Revision or Quiz sessions of the category are recent', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2, K3]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.practice('kanji', 'revise', [[K2, 'wrong']]);
    log.practice('kanji', 'quiz', [[K3, 'timeout']]);
    const progress = projectProgress(log.events);
    expect([...recentlyAskedItems(progress, 'kanji')].sort()).toEqual([K1, K2, K3].sort());
    expect(progress.sessions.map((s) => s.mode)).toEqual(['learn', 'quiz', 'revise', 'quiz']);
    expect(progress.sessions[1]?.askedItemIds).toEqual([K1]);
  });

  it('R44: Learning sessions, other categories and sessions that asked nothing do not count', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    for (let i = 0; i < 4; i++) {
      log.learn('kanji', [K3]);
      log.practice('kana', 'quiz', [['kana:あ', 'correct']]);
      log.start('kanji', 'revise');
    }
    expect([...recentlyAskedItems(projectProgress(log.events), 'kanji')]).toEqual([K1]);
  });

  it('R44: an interrupted session counts with the items it asked', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    const progress = projectProgress(log.events);
    expect([...recentlyAskedItems(progress, 'kanji')]).toEqual([K1]);
    expect(scoreOf(progress, K1)).toBe(1);
  });

  it('R18: an item last asked 5 sessions ago is no longer recent', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    for (let i = 0; i < 3; i++) log.practice('kanji', 'revise', [[K2, 'correct']]);
    expect(recentlyAskedItems(projectProgress(log.events), 'kanji').has(K1)).toBe(true);
    log.practice('kanji', 'quiz', [[K2, 'correct']]);
    expect(recentlyAskedItems(projectProgress(log.events), 'kanji').has(K1)).toBe(false);
    expect(recentlyAskedItems(projectProgress(log.events), 'kanji', 5).has(K1)).toBe(true);
  });

  it('the projection does not depend on input order or duplicated events', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2, K3]);
    log.practice('kanji', 'quiz', [
      [K1, 'correct'],
      [K2, 'wrong'],
    ]);
    log.practice('kanji', 'revise', [[K3, 'timeout']]);
    log.practice('kanji', 'quiz', [
      [K3, 'correct'],
      [K1, 'correct'],
    ]);
    const expected = projectProgress(log.events);
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seededRng(seed);
      const mixed: ProgressEvent[] = shuffle(rng, [...log.events, ...log.events]);
      expect(projectProgress(mixed)).toEqual(expected);
    }
    const before = [...log.events];
    projectProgress(shuffle(seededRng(1), log.events));
    expect(log.events).toEqual(before);
  });

  it('events at the same time replay in id order', () => {
    const a = { id: 'a', ts: 5, device: 'pc', kind: 'learned', sessionId: 's', itemIds: [] } as const;
    const b = { ...a, id: 'b' };
    expect(compareEvents(a, b)).toBeLessThan(0);
    expect(compareEvents(b, a)).toBeGreaterThan(0);
    expect(compareEvents(a, { ...a })).toBe(0);
    expect(compareEvents({ ...b, ts: 4 }, a)).toBeLessThan(0);
  });

  it('R14, R43: events timed before their session start (the clock went back) still count', () => {
    const log = new EventLog();
    const learn = log.learn('kanji', [K1]);
    const quiz = log.start('kanji', 'quiz');
    const startedAt = log.ts;
    const early = (event: ProgressEvent): ProgressEvent => ({ ...event, ts: startedAt - 60_000 });
    log.answer(quiz, K1, 'correct');
    log.learned(learn, [K2]);
    // Both events get a time one minute before the quiz started.
    const events = log.events.map((event, i) => (i >= log.events.length - 2 ? early(event) : event));
    const progress = projectProgress(events);
    expect(scoreOf(progress, K1)).toBe(1);
    expect(isLearned(progress, K2)).toBe(true);
    // Same time as the session start, with an id that sorts first: still counted.
    const sameTs: ProgressEvent[] = [
      { id: 'a', ts: 5, device: 'pc', kind: 'answer', sessionId: 'q', itemId: K3, outcome: 'correct' },
      { id: 'b', ts: 5, device: 'pc', kind: 'sessionStarted', sessionId: 'q', category: 'kanji', mode: 'quiz' },
    ];
    expect(scoreOf(projectProgress(sameTs), K3)).toBe(1);
  });

  it('an answer whose session is unknown changes nothing', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    log.answer('no-such-session', K1, 'correct');
    const progress = projectProgress(log.events);
    expect(scoreOf(progress, K1)).toBe(0);
    expect(progress.items.get(K1)?.lastAskedAt).not.toBe(log.ts);
  });

  it('R53, R14: a score set by hand replaces the score, and later quiz answers go on from it', () => {
    const log = new EventLog();
    log.learn('kanji', [K1, K2]);
    log.practice('kanji', 'quiz', [[K1, 'correct']]);
    log.scoreSet([K1, K2], 7);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(7);
    log.practice('kanji', 'quiz', [
      [K1, 'correct'],
      [K2, 'wrong'],
    ]);
    const progress = projectProgress(log.events);
    expect(scoreOf(progress, K1)).toBe(8);
    expect(scoreOf(progress, K2)).toBe(5);
  });

  it('R53, R43: setting a score marks a new item as learned; "not learned" puts it back, and it can be learned again', () => {
    const log = new EventLog();
    log.scoreSet([K1], 9);
    expect(isLearned(projectProgress(log.events), K1)).toBe(true);
    expect(projectProgress(log.events).items.get(K1)?.learnedAt).toBe(log.ts);
    expect(categoryStatus(projectProgress(log.events), [K1, K2])).toEqual({ known: 1, learned: 1, total: 2 });
    log.scoreSet([K1], null);
    expect(isLearned(projectProgress(log.events), K1)).toBe(false);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(0);
    log.learn('kanji', [K1]);
    expect(isLearned(projectProgress(log.events), K1)).toBe(true);
    expect(scoreOf(projectProgress(log.events), K1)).toBe(0);
  });

  it('R53: setting the score of a learned item keeps the time it was learned', () => {
    const log = new EventLog();
    log.learn('kanji', [K1]);
    const learnedAt = log.ts;
    log.scoreSet([K1], 3);
    expect(projectProgress(log.events).items.get(K1)?.learnedAt).toBe(learnedAt);
  });

  it('R53, R3, R44: a score set by hand is no activity and no session', () => {
    const log = new EventLog();
    log.scoreSet([K1], 9);
    const progress = projectProgress(log.events);
    expect(progress.lastActivity.size).toBe(0);
    expect(progress.sessions).toEqual([]);
    expect(recentlyAskedItems(progress, 'kanji').size).toBe(0);
  });
});
