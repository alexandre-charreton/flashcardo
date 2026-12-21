/**
 * Progress projection (ADR-011): replays the event log into scores, learned items, sessions and last activity.
 * Pure; the input is never mutated.
 */
import { compareEvents, type ProgressEvent, type SessionMode } from './events';
import type { Category } from './items';
import { INITIAL_SCORE, isKnown, scoreAfterQuizAnswer } from './score';

export interface ItemProgress {
  readonly score: number;
  readonly learnedAt: number | null;
  readonly lastAskedAt: number | null;
  /** The cue of the latest answer that has one (grammar, ADR-021 §2). */
  readonly lastCue?: number;
}

export interface SessionSummary {
  readonly sessionId: string;
  readonly category: Category;
  readonly mode: SessionMode;
  readonly startedAt: number;
  /** Items with at least one answer in the session, in first-answer order. */
  readonly askedItemIds: readonly string[];
}

export interface Progress {
  readonly items: ReadonlyMap<string, ItemProgress>;
  /** In start order. */
  readonly sessions: readonly SessionSummary[];
  readonly lastActivity: ReadonlyMap<Category, number>;
}

interface MutableSession {
  sessionId: string;
  category: Category;
  mode: SessionMode;
  startedAt: number;
  askedItemIds: string[];
}

export function projectProgress(events: readonly ProgressEvent[]): Progress {
  const unique = new Map<string, ProgressEvent>();
  for (const event of events) if (!unique.has(event.id)) unique.set(event.id, event);
  const ordered = [...unique.values()].sort(compareEvents);

  const items = new Map<string, ItemProgress>();
  const sessions = new Map<string, MutableSession>();
  const lastActivity = new Map<Category, number>();
  const itemOf = (id: string): ItemProgress =>
    items.get(id) ?? { score: INITIAL_SCORE, learnedAt: null, lastAskedAt: null };

  // First pass: every session, so an event timed before its session start (the device clock went back, or the same
  // ts with an id that sorts first) is still placed in its mode and category. The first start event of a session wins.
  for (const event of ordered) {
    if (event.kind === 'sessionStarted' && !sessions.has(event.sessionId)) {
      sessions.set(event.sessionId, {
        sessionId: event.sessionId,
        category: event.category,
        mode: event.mode,
        startedAt: event.ts,
        askedItemIds: [],
      });
    }
  }

  for (const event of ordered) {
    // Readings have no session (ADR-019 §1): only their finished attempts count, as the Reading last activity (R3).
    if (event.kind === 'readingAttempt') {
      lastActivity.set('reading', event.ts);
      continue;
    }
    if (event.kind === 'readingUnlocked') continue;
    if (event.kind === 'scoreSet') {
      for (const id of event.itemIds) {
        const current = itemOf(id);
        items.set(
          id,
          event.score === null
            ? { ...current, score: INITIAL_SCORE, learnedAt: null }
            : { ...current, score: event.score, learnedAt: current.learnedAt ?? event.ts },
        );
      }
      continue;
    }
    const session = sessions.get(event.sessionId);
    if (!session) continue; // An event of an unknown session cannot be placed in a mode or a category.
    // R3: learning or a review was done. A session that was only opened does not count.
    if (event.kind !== 'sessionStarted') lastActivity.set(session.category, event.ts);

    if (event.kind === 'answer') {
      const current = itemOf(event.itemId);
      items.set(event.itemId, {
        ...current,
        score: session.mode === 'quiz' ? scoreAfterQuizAnswer(current.score, event.outcome) : current.score,
        lastAskedAt: event.ts,
        ...(event.cue === undefined ? {} : { lastCue: event.cue }),
      });
      if (!session.askedItemIds.includes(event.itemId)) session.askedItemIds.push(event.itemId);
    } else if (event.kind === 'learned') {
      for (const id of event.itemIds) {
        const current = itemOf(id);
        if (current.learnedAt === null) items.set(id, { ...current, learnedAt: event.ts });
      }
    }
  }

  return {
    items,
    sessions: [...sessions.values()].sort((a, b) => a.startedAt - b.startedAt),
    lastActivity,
  };
}

export function scoreOf(progress: Progress, itemId: string): number {
  return progress.items.get(itemId)?.score ?? INITIAL_SCORE;
}

/** The cue of the item's latest answer that has one; undefined before any (R30, ADR-021 §2). */
export function lastCueOf(progress: Progress, itemId: string): number | undefined {
  return progress.items.get(itemId)?.lastCue;
}

export function isLearned(progress: Progress, itemId: string): boolean {
  return (progress.items.get(itemId)?.learnedAt ?? null) !== null;
}

export interface CategoryStatus {
  readonly known: number;
  readonly learned: number;
  readonly total: number;
}

/** R2: known (learned, score ≥ 8, R4) and learned items out of the category's items. */
export function categoryStatus(progress: Progress, categoryItemIds: readonly string[]): CategoryStatus {
  let known = 0;
  let learned = 0;
  for (const id of categoryItemIds) {
    if (!isLearned(progress, id)) continue;
    learned++;
    if (isKnown(scoreOf(progress, id))) known++;
  }
  return { known, learned, total: categoryItemIds.length };
}

/** R44: items asked in the last `sessionCount` Revision or Quiz sessions of the category that asked at least one item. */
export function recentlyAskedItems(progress: Progress, category: Category, sessionCount = 4): ReadonlySet<string> {
  const recent = progress.sessions
    .filter((s) => s.category === category && s.mode !== 'learn' && s.askedItemIds.length > 0)
    .slice(-sessionCount);
  return new Set(recent.flatMap((s) => s.askedItemIds));
}
