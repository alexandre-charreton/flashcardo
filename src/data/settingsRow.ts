/** Shared by both ProgressRepository implementations: what a stored settings value may be read as. */
import { DEFAULT_SETTINGS, validateSettings, type EngineSettings } from '../domain/settings';
import type { SettingsRecord } from './progressRepository';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** A stored value of the wrong shape or with any problem reads as the defaults (R46, R47, R48.1). */
export function readSettings(value: unknown): EngineSettings {
  if (!isRecord(value) || !isRecord(value.learnFrom)) return DEFAULT_SETTINGS;
  const { learnSize, reviseSize, quizSize, t0Seconds, t10Seconds } = value;
  const { kanji, lesson } = value.learnFrom;
  const numbers = [learnSize, reviseSize, quizSize, t0Seconds, t10Seconds];
  const lessonOk = (v: unknown): v is number | null => v === null || typeof v === 'number';
  if (!numbers.every((n) => typeof n === 'number') || !lessonOk(kanji) || !lessonOk(lesson)) return DEFAULT_SETTINGS;
  const settings: EngineSettings = {
    learnSize: learnSize as number,
    reviseSize: reviseSize as number,
    quizSize: quizSize as number,
    t0Seconds: t0Seconds as number,
    t10Seconds: t10Seconds as number,
    learnFrom: { kanji, lesson },
  };
  return validateSettings(settings).length === 0 ? settings : DEFAULT_SETTINGS;
}

/** Throws "Invalid settings: <first problem>" when the settings are refused. */
export function assertValidSettings(settings: EngineSettings): void {
  const [problem] = validateSettings(settings);
  if (problem) throw new Error(`Invalid settings: ${problem.message}`);
}

/**
 * The save time of settings stored before Phase 5, which had none: later than "never saved" (0), so they are sent to a
 * new device, and earlier than any save that has a time, so a real save still wins (ADR-016 §4).
 */
export const SAVED_BEFORE_SYNC = 1;

/** A stored settings value and its save time. Settings that read as the defaults (none, or not valid) have time 0. */
export function readSettingsRecord(value: unknown, savedAt: unknown): SettingsRecord {
  const settings = readSettings(value);
  if (settings === DEFAULT_SETTINGS) return { settings, savedAt: 0 };
  const time = typeof savedAt === 'number' && Number.isFinite(savedAt) && savedAt > 0 ? savedAt : SAVED_BEFORE_SYNC;
  return { settings, savedAt: time };
}
