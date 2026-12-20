/** The check every event read from Drive must pass before it is stored (ADR-016 §6). Extra keys are dropped. */
import { z } from 'zod';
import type { ProgressEvent } from '../domain/events';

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
  z.object({ ...base, kind: z.literal('learned'), itemIds: z.array(text).max(1000) }),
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
]);

/** The event, or null when the value is not a valid ProgressEvent. */
export function parseEvent(value: unknown): ProgressEvent | null {
  const result = EventSchema.safeParse(value);
  return result.success ? result.data : null;
}
