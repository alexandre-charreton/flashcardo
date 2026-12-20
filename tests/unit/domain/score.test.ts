import { describe, expect, it } from 'vitest';
import {
  INITIAL_SCORE,
  KNOWN_SCORE,
  SCORE_MAX,
  SCORE_MIN,
  isKnown,
  scoreAfterQuizAnswer,
} from '../../../src/domain/score';

describe('score', () => {
  it('R14: a correct quiz answer adds 1 point and a wrong one removes 2', () => {
    expect(scoreAfterQuizAnswer(5, 'correct')).toBe(6);
    expect(scoreAfterQuizAnswer(5, 'wrong')).toBe(3);
  });

  it('R15: a time-out counts as a wrong answer', () => {
    expect(scoreAfterQuizAnswer(5, 'timeout')).toBe(3);
  });

  it('R16: the score stays between 0 and 10', () => {
    expect([SCORE_MIN, SCORE_MAX]).toEqual([0, 10]);
    expect(scoreAfterQuizAnswer(10, 'correct')).toBe(10);
    expect(scoreAfterQuizAnswer(1, 'wrong')).toBe(0);
    expect(scoreAfterQuizAnswer(0, 'timeout')).toBe(0);
    for (let s = 0; s <= 10; s++) {
      for (const outcome of ['correct', 'wrong', 'timeout'] as const) {
        const next = scoreAfterQuizAnswer(s, outcome);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThanOrEqual(10);
      }
    }
  });

  it('R43: a new item starts at score 0', () => {
    expect(INITIAL_SCORE).toBe(0);
  });

  it('R4: an item is known from score 8', () => {
    expect(KNOWN_SCORE).toBe(8);
    expect(isKnown(7)).toBe(false);
    expect(isKnown(8)).toBe(true);
    expect(isKnown(10)).toBe(true);
  });
});
