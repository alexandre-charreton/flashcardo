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
}

/** Written at the Learning result screen (R48.3). */
export interface LearnedEvent extends EventBase {
  readonly kind: 'learned';
  readonly sessionId: string;
  readonly itemIds: readonly string[];
}

export type ProgressEvent = SessionStartedEvent | AnswerEvent | LearnedEvent;

/** Replay order: by ts, then by id. */
export function compareEvents(a: ProgressEvent, b: ProgressEvent): number {
  return a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
