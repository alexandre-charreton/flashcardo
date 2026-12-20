import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { CORRECT_FEEDBACK_MS, secondsLeftLabel, timeAllowedMs, timerColour } from '../../../src/domain/timer';

describe('timer', () => {
  it('R47: the time allowed is 12 s at score 0, 8 s at score 5 and 4 s at score 10', () => {
    expect(timeAllowedMs(0, DEFAULT_SETTINGS)).toBe(12_000);
    expect(timeAllowedMs(5, DEFAULT_SETTINGS)).toBe(8_000);
    expect(timeAllowedMs(10, DEFAULT_SETTINGS)).toBe(4_000);
    expect(timeAllowedMs(3, DEFAULT_SETTINGS)).toBe(9_600);
  });

  it('R23: a lower score always gives more time', () => {
    for (let s = 0; s < 10; s++) {
      expect(timeAllowedMs(s, DEFAULT_SETTINGS)).toBeGreaterThan(timeAllowedMs(s + 1, DEFAULT_SETTINGS));
    }
  });

  it('R47: changing T0 and T10 changes the time linearly between them', () => {
    const settings = { t0Seconds: 20, t10Seconds: 10 };
    expect([0, 5, 10].map((s) => timeAllowedMs(s, settings))).toEqual([20_000, 15_000, 10_000]);
    expect(timeAllowedMs(7, { t0Seconds: 9, t10Seconds: 9 })).toBe(9_000);
    expect(timeAllowedMs(1, { t0Seconds: 7, t10Seconds: 4 })).toBe(6_700);
  });

  it('R30: a grammar question gets double the time: 24 s, 16 s and 8 s', () => {
    expect([0, 5, 10].map((s) => timeAllowedMs(s, DEFAULT_SETTINGS, 'grammar'))).toEqual([24_000, 16_000, 8_000]);
  });

  it('R22: the bar is green above 75 % left, yellow above 50 %, orange above 25 % and red at 25 % or less', () => {
    const at = (remaining: number) => timerColour(remaining, 8_000);
    expect(at(8_000)).toBe('green');
    expect(at(6_001)).toBe('green');
    expect(at(6_000)).toBe('yellow');
    expect(at(4_001)).toBe('yellow');
    expect(at(4_000)).toBe('orange');
    expect(at(2_001)).toBe('orange');
    expect(at(2_000)).toBe('red');
    expect(at(0)).toBe('red');
    expect(at(-50)).toBe('red');
  });

  it('R22: the label shows whole seconds rounded up', () => {
    expect(secondsLeftLabel(7_000)).toBe('7 s');
    expect(secondsLeftLabel(6_001)).toBe('7 s');
    expect(secondsLeftLabel(1)).toBe('1 s');
    expect(secondsLeftLabel(0)).toBe('0 s');
    expect(secondsLeftLabel(-5)).toBe('0 s');
  });

  it('R47: after a correct answer the next question starts after 1.2 s', () => {
    expect(CORRECT_FEEDBACK_MS).toBe(1_200);
  });
});
