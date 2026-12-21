/** Progress events, schema 1 (ADR-011). Append-only; sync merges logs by id. */
import type { Category } from './items';
import type { AnswerOutcome } from './score';

export type SessionMode = 'learn' | 'revise' | 'quiz';

interface EventBase {
  /** Unique (the app generates it). */
  readonly id: string;
  /** Milliseconds since the Unix epoch, from the injected clock. */
  readonly ts: number;
  readonly device: string;
}

export interface SessionStartedEvent extends EventBase {
  readonly kind: 'sessionStarted';
  readonly sessionId: string;
  readonly category: Category;
  readonly mode: SessionMode;
}

/** A learning-check, revision or quiz answer; the mode is the session's. */
export interface AnswerEvent extends EventBase {
  readonly kind: 'answer';
  readonly sessionId: string;
  readonly itemId: string;
  readonly outcome: AnswerOutcome;
  /** The grammar cue that was asked (ADR-021 §2); absent for other items and in answers written before Phase 7. */
  readonly cue?: number;
}

/** Written at the Learning result screen (R48.3). */
export interface LearnedEvent extends EventBase {
  readonly kind: 'learned';
  readonly sessionId: string;
  readonly itemIds: readonly string[];
}

/** The app found readings that the unlock rule opens (R39 "stays unlocked", ADR-019 §1). No session. */
export interface ReadingUnlockedEvent extends EventBase {
  readonly kind: 'readingUnlocked';
  readonly readingIds: readonly string[];
}

/** One finished reading attempt (R42, ADR-019 §1). No session: readings stay out of scores and spacing. */
export interface ReadingAttemptEvent extends EventBase {
  readonly kind: 'readingAttempt';
  readonly readingId: string;
  readonly correct: number;
  readonly counted: number;
}

/** Scores set by hand on the Scores page (R53, ADR-022). No session: it is no activity and spaces nothing. */
export interface ScoreSetEvent extends EventBase {
  readonly kind: 'scoreSet';
  /** At most MAX_ITEMS_PER_EVENT. */
  readonly itemIds: readonly string[];
  /** 0..10; an item not learned becomes learned. Null: back to not learned. */
  readonly score: number | null;
}

/** The most item ids one event may name (the sync schema refuses more). */
export const MAX_ITEMS_PER_EVENT = 1000;

/** A new kind must also raise EVENT_KINDS in src/sync/engine.ts (ADR-022 §4). */
export type ProgressEvent =
  SessionStartedEvent | AnswerEvent | LearnedEvent | ReadingUnlockedEvent | ReadingAttemptEvent | ScoreSetEvent;

/** Replay order: by ts, then by id. */
export function compareEvents(a: ProgressEvent, b: ProgressEvent): number {
  return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
