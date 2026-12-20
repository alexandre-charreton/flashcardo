/** Timer rules (R22, R23, R30.1, R47). The bar and its animation are UI (Phase 4); these are the numbers it shows. */
import type { EngineSettings } from './settings';

export type TimerKind = 'normal' | 'grammar';

/** (T0 − (T0 − T10) × score / 10) s, × 2 for grammar (R30.1), rounded to whole ms. */
export function timeAllowedMs(
  score: number,
  settings: Pick<EngineSettings, 't0Seconds' | 't10Seconds'>,
  kind: TimerKind = 'normal',
): number {
  const { t0Seconds: t0, t10Seconds: t10 } = settings;
  const seconds = t0 - ((t0 - t10) * score) / 10;
  return Math.round(seconds * 1000 * (kind === 'grammar' ? 2 : 1));
}

export type TimerColour = 'green' | 'yellow' | 'orange' | 'red';

/** By the share of the allowed time still left: > 75 % green, > 50 % yellow, > 25 % orange, else red (R22). */
export function timerColour(remainingMs: number, allowedMs: number): TimerColour {
  const left = remainingMs / allowedMs;
  if (left > 0.75) return 'green';
  if (left > 0.5) return 'yellow';
  if (left > 0.25) return 'orange';
  return 'red';
}

/** "7 s": whole seconds rounded up, never below "0 s" (R22). */
export function secondsLeftLabel(remainingMs: number): string {
  return `${Math.max(0, Math.ceil(remainingMs / 1000))} s`;
}

/** R47.1: after a correct answer the next question starts after this delay. */
export const CORRECT_FEEDBACK_MS = 1200;
