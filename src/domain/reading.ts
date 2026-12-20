/** Reading states and the Reading tile summary (R39, R42; ADR-019 §2). Pure. */
import type { ProgressEvent } from './events';
import type { Item } from './items';
import { itemsLeftToUnlock, type ItemsLeft } from './readingRules';

/** What the rules need of a reading. */
export interface ReadingRef {
  readonly id: string;
  readonly lesson: number;
  readonly order: number;
}

export type ReadingState =
  | { readonly id: string; readonly state: 'locked'; readonly left: ItemsLeft }
  | { readonly id: string; readonly state: 'new' }
  | {
      readonly id: string;
      readonly state: 'done';
      /** The latest finished attempt, rounded down. */
      readonly percent: number;
      readonly known: boolean;
      readonly at: number;
    };

export type DoneReading = Extract<ReadingState, { readonly state: 'done' }>;

/** A reading is known when its latest finished attempt reaches this percent (R42). */
export const KNOWN_PERCENT = 80;

export const attemptPercent = (correct: number, counted: number): number =>
  counted === 0 ? 100 : Math.floor((100 * correct) / counted);

interface Latest {
  readonly ts: number;
  readonly id: string;
  readonly percent: number;
}

/** One state per reading, in Genki order. */
export function readingStates(
  readings: readonly ReadingRef[],
  items: readonly Item[],
  events: readonly ProgressEvent[],
  isLearned: (itemId: string) => boolean,
): ReadingState[] {
  const latest = new Map<string, Latest>();
  const recorded = new Set<string>();
  for (const event of events) {
    if (event.kind === 'readingUnlocked') for (const id of event.readingIds) recorded.add(id);
    if (event.kind !== 'readingAttempt') continue;
    const known = latest.get(event.readingId);
    if (known === undefined || event.ts > known.ts || (event.ts === known.ts && event.id > known.id)) {
      latest.set(event.readingId, {
        ts: event.ts,
        id: event.id,
        percent: attemptPercent(event.correct, event.counted),
      });
    }
  }
  return [...readings]
    .sort((a, b) => a.order - b.order)
    .map((reading): ReadingState => {
      const done = latest.get(reading.id);
      if (done !== undefined) {
        return {
          id: reading.id,
          state: 'done',
          percent: done.percent,
          known: done.percent >= KNOWN_PERCENT,
          at: done.ts,
        };
      }
      if (recorded.has(reading.id)) return { id: reading.id, state: 'new' };
      const left = itemsLeftToUnlock(reading.lesson, items, isLearned);
      return left.kana + left.kanji + left.lesson === 0
        ? { id: reading.id, state: 'new' }
        : { id: reading.id, state: 'locked', left };
    });
}

/** Readings that are open now and that no `readingUnlocked` or `readingAttempt` event names yet (ADR-019 §1). */
export function newUnlocks(states: readonly ReadingState[], events: readonly ProgressEvent[]): string[] {
  const named = new Set<string>();
  for (const event of events) {
    if (event.kind === 'readingUnlocked') for (const id of event.readingIds) named.add(id);
    if (event.kind === 'readingAttempt') named.add(event.readingId);
  }
  return states.filter((s) => s.state !== 'locked' && !named.has(s.id)).map((s) => s.id);
}

export interface ReadingSummary {
  readonly known: number;
  readonly total: number;
  /** The latest finished attempt, or null. */
  readonly lastActivity: number | null;
  /** The first reading without a finished attempt, in Genki order, or null. */
  readonly next: ReadingState | null;
  /** The first locked reading, for the "still to learn" message, or null. */
  readonly nextLocked: ReadingState | null;
  readonly done: readonly DoneReading[];
}

export function readingSummary(states: readonly ReadingState[]): ReadingSummary {
  const done = states.filter((s): s is DoneReading => s.state === 'done');
  return {
    known: done.filter((s) => s.known).length,
    total: states.length,
    lastActivity: done.reduce<number | null>((max, s) => (max === null || s.at > max ? s.at : max), null),
    next: states.find((s) => s.state === 'new') ?? null,
    nextLocked: states.find((s) => s.state === 'locked') ?? null,
    done,
  };
}
