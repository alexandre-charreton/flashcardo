/** The check every event read from Drive must pass before it is stored (ADR-016 §6). Extra keys are dropped. */
import { z } from 'zod';
import { MAX_ITEMS_PER_EVENT, type ProgressEvent } from '../domain/events';
import { SCORE_MAX, SCORE_MIN } from '../domain/score';

const text = z.string().min(1).max(200);
const noSession = { id: text, ts: z.number().int().nonnegative().finite(), device: text };
const base = { ...noSession, sessionId: text };

const EventSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('sessionStarted'),
    category: z.enum(['kana', 'kanji', 'lesson', 'reading']),
    mode: z.enum(['learn', 'revise', 'quiz']),
  }),
  z.object({
    ...base,
    kind: z.literal('answer'),
    itemId: text,
    outcome: z.enum(['correct', 'wrong', 'timeout']),
    // The grammar cue asked (ADR-021 §2); optional, so answers written before Phase 7 still pass.
    cue: z.number().int().min(0).max(999).optional(),
  }),
  z.object({ ...base, kind: z.literal('learned'), itemIds: z.array(text).max(MAX_ITEMS_PER_EVENT) }),
  // Readings have no session (ADR-019 §1).
  z.object({ ...noSession, kind: z.literal('readingUnlocked'), readingIds: z.array(text).min(1).max(1000) }),
  z
    .object({
      ...noSession,
      kind: z.literal('readingAttempt'),
      readingId: text,
      correct: z.number().int().nonnegative(),
      counted: z.number().int().nonnegative(),
    })
    .refine((e) => e.correct <= e.counted, 'correct must not exceed counted'),
  // Scores set by hand (ADR-022).
  z.object({
    ...noSession,
    kind: z.literal('scoreSet'),
    itemIds: z.array(text).min(1).max(MAX_ITEMS_PER_EVENT),
    score: z.number().int().min(SCORE_MIN).max(SCORE_MAX).nullable(),
  }),
]);

/** The event, or null when the value is not a valid ProgressEvent. */
export function parseEvent(value: unknown): ProgressEvent | null {
  const result = EventSchema.safeParse(value);
  return result.success ? result.data : null;
}
