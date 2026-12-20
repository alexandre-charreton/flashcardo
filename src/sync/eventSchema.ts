/** The check every event read from Drive must pass before it is stored (ADR-016 §6). Extra keys are dropped. */
import { z } from 'zod';
import type { ProgressEvent } from '../domain/events';

const text = z.string().min(1).max(200);
const base = { id: text, ts: z.number().int().nonnegative().finite(), device: text, sessionId: text };

const EventSchema = z.discriminatedUnion('kind', [
  z.object({
    ...base,
    kind: z.literal('sessionStarted'),
    category: z.enum(['kana', 'kanji', 'lesson', 'reading']),
    mode: z.enum(['learn', 'revise', 'quiz']),
  }),
  z.object({ ...base, kind: z.literal('answer'), itemId: text, outcome: z.enum(['correct', 'wrong', 'timeout']) }),
  z.object({ ...base, kind: z.literal('learned'), itemIds: z.array(text).max(1000) }),
]);

/** The event, or null when the value is not a valid ProgressEvent. */
export function parseEvent(value: unknown): ProgressEvent | null {
  const result = EventSchema.safeParse(value);
  return result.success ? result.data : null;
}
