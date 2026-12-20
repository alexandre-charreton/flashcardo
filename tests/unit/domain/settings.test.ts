import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SETTING_LIMITS, validateSettings, type EngineSettings } from '../../../src/domain/settings';

const keysOf = (s: EngineSettings): string[] => validateSettings(s).map((p) => p.key);
const withValue = (patch: Partial<EngineSettings>): EngineSettings => ({ ...DEFAULT_SETTINGS, ...patch });

describe('settings', () => {
  it('R46: the default sizes are 5, 15 and 20 and each has its range', () => {
    expect([DEFAULT_SETTINGS.learnSize, DEFAULT_SETTINGS.reviseSize, DEFAULT_SETTINGS.quizSize]).toEqual([5, 15, 20]);
    expect(validateSettings(DEFAULT_SETTINGS)).toEqual([]);
    expect(SETTING_LIMITS.learnSize).toEqual([1, 20]);
    for (const [key, [min, max]] of [
      ['learnSize', [1, 20]],
      ['reviseSize', [5, 50]],
      ['quizSize', [5, 50]],
    ] as const) {
      expect(keysOf(withValue({ [key]: min }))).toEqual([]);
      expect(keysOf(withValue({ [key]: max }))).toEqual([]);
      expect(keysOf(withValue({ [key]: min - 1 }))).toEqual([key]);
      expect(keysOf(withValue({ [key]: max + 1 }))).toEqual([key]);
      expect(keysOf(withValue({ [key]: min + 0.5 }))).toEqual([key]);
    }
    expect(validateSettings(withValue({ quizSize: 51 }))[0]?.message).toBe(
      'Quiz size must be a whole number from 5 to 50.',
    );
  });

  it('R47: the timer defaults are 12 s and 4 s, whole seconds from 2 to 60, and T10 cannot exceed T0', () => {
    expect([DEFAULT_SETTINGS.t0Seconds, DEFAULT_SETTINGS.t10Seconds]).toEqual([12, 4]);
    expect(keysOf(withValue({ t0Seconds: 60, t10Seconds: 2 }))).toEqual([]);
    expect(keysOf(withValue({ t0Seconds: 61 }))).toEqual(['t0Seconds']);
    expect(keysOf(withValue({ t10Seconds: 1 }))).toEqual(['t10Seconds']);
    expect(keysOf(withValue({ t0Seconds: 7.5 }))).toEqual(['t0Seconds']);
    expect(keysOf(withValue({ t0Seconds: 5, t10Seconds: 5 }))).toEqual([]);
    expect(keysOf(withValue({ t0Seconds: 5, t10Seconds: 6 }))).toEqual(['t10Seconds']);
    expect(validateSettings(withValue({ t0Seconds: 5, t10Seconds: 6 }))[0]?.message).toBe(
      'The time at score 10 cannot be longer than the time at score 0.',
    );
  });

  it('R48: the lesson pickers default to From the start and accept Kanjis L3–L23 and Lessons L0–L23', () => {
    expect(DEFAULT_SETTINGS.learnFrom).toEqual({ kanji: null, lesson: null });
    const learnFrom = (kanji: number | null, lesson: number | null) =>
      keysOf(withValue({ learnFrom: { kanji, lesson } }));
    expect(learnFrom(3, 0)).toEqual([]);
    expect(learnFrom(23, 23)).toEqual([]);
    expect(learnFrom(2, null)).toEqual(['learnFrom.kanji']);
    expect(learnFrom(24, null)).toEqual(['learnFrom.kanji']);
    expect(learnFrom(null, -1)).toEqual(['learnFrom.lesson']);
    expect(learnFrom(null, 24)).toEqual(['learnFrom.lesson']);
    expect(learnFrom(null, 2.5)).toEqual(['learnFrom.lesson']);
  });
});
