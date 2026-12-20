/** A Progress value built directly (no replay), for tests of functions that read progress. */
import type { Category } from '../../src/domain/items';
import type { Progress, SessionSummary } from '../../src/domain/progress';

export interface ItemState {
  readonly score: number;
  /** Default true. */
  readonly learned?: boolean;
  readonly lastAskedAt?: number | null;
}

export function makeProgress(
  items: Readonly<Record<string, ItemState>>,
  sessions: readonly Omit<SessionSummary, 'startedAt'>[] = [],
): Progress {
  return {
    items: new Map(
      Object.entries(items).map(([id, state]) => [
        id,
        { score: state.score, learnedAt: state.learned === false ? null : 1, lastAskedAt: state.lastAskedAt ?? null },
      ]),
    ),
    sessions: sessions.map((s, i) => ({ ...s, startedAt: 100 + i })),
    lastActivity: new Map<Category, number>(),
  };
}

/** A Revision or Quiz session summary that asked the given items. */
export const askedIn = (
  category: Category,
  askedItemIds: readonly string[],
  mode: 'revise' | 'quiz' = 'quiz',
  sessionId = `s-${askedItemIds.join('-')}-${mode}`,
): Omit<SessionSummary, 'startedAt'> => ({ sessionId, category, mode, askedItemIds });
