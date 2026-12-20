/** Deterministic study services for component tests (ADR-014 §5): a settable clock, counter ids, a theme store. */
import type { Clock } from '../../src/domain/types';
import type { ThemeChoice, ThemeStore } from '../../src/ui/theme';

export const TEST_NOW = Date.parse('2026-12-20T09:00:00.000Z');

/** Reads Date.now(), so Vitest fake timers move it; without fake timers it is the real time. */
export const fakeTimersClock: Clock = { now: () => Date.now() };

export function fixedClock(ms = TEST_NOW): Clock & { set(ms: number): void } {
  let now = ms;
  return {
    now: () => now,
    set: (next: number) => {
      now = next;
    },
  };
}

export function counterIds(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

export function memoryThemeStore(initial: ThemeChoice = 'system'): ThemeStore & { readonly chosen: ThemeChoice[] } {
  let current = initial;
  const chosen: ThemeChoice[] = [];
  return {
    chosen,
    current: () => current,
    choose(choice) {
      current = choice;
      chosen.push(choice);
    },
  };
}
