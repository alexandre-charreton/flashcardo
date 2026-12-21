/** Makes and stores the events of one session as they happen (ADR-014 §3, R44, R48.3). */
import type { ProgressRepository } from '../../data/progressRepository';
import type { AnswerEvent, LearnedEvent, SessionMode, SessionStartedEvent } from '../../domain/events';
import type { Category } from '../../domain/items';
import type { AnswerOutcome } from '../../domain/score';
import type { Clock } from '../../domain/types';

export type SessionEvent = SessionStartedEvent | AnswerEvent | LearnedEvent;

export interface RecorderDeps {
  readonly progress: ProgressRepository;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly device: string;
  /** Called with each event as soon as it is made, before its write settles: the screen plans from it at once. */
  readonly onEvent?: (event: SessionEvent) => void;
}

export interface SessionRecorder {
  readonly sessionId: string;
  /** Each promise settles when its event is stored, and rejects if it could not be. */
  start(): Promise<SessionStartedEvent>;
  /** `cue`: the grammar cue that was asked (ADR-021 §2). */
  answer(itemId: string, outcome: AnswerOutcome, cue?: number): Promise<AnswerEvent>;
  learned(itemIds: readonly string[]): Promise<LearnedEvent>;
  /** Resolves when every write queued so far has settled (stored or failed). */
  settled(): Promise<void>;
}

/** Writes go one after the other. An answer or learned event is stored only once its session start is: a stored
 *  answer whose session is unknown would be skipped by projectProgress. A failed start write is tried again before
 *  the next write (appendEvent is idempotent by id). */
export function createSessionRecorder(deps: RecorderDeps, category: Category, mode: SessionMode): SessionRecorder {
  const sessionId = deps.newId();
  const base = () => ({ id: deps.newId(), ts: deps.clock.now(), device: deps.device, sessionId });
  let startEvent: SessionStartedEvent | null = null;
  let startStored = false;
  let queue: Promise<unknown> = Promise.resolve();

  const storeStart = async (): Promise<void> => {
    if (startEvent === null || startStored) return;
    await deps.progress.appendEvent(startEvent);
    startStored = true;
  };
  const enqueue = <E extends SessionEvent>(event: E, write: () => Promise<void>): Promise<E> => {
    deps.onEvent?.(event);
    const done = queue.then(write).then(() => event);
    queue = done.catch(() => undefined);
    return done;
  };
  return {
    sessionId,
    settled: () => queue.then(() => undefined),
    start: () => {
      const event: SessionStartedEvent = { ...base(), kind: 'sessionStarted', category, mode };
      startEvent = event;
      return enqueue(event, storeStart);
    },
    answer: (itemId, outcome, cue) => {
      const event: AnswerEvent = { ...base(), kind: 'answer', itemId, outcome, ...(cue === undefined ? {} : { cue }) };
      return enqueue(event, async () => {
        await storeStart();
        await deps.progress.appendEvent(event);
      });
    },
    learned: (itemIds) => {
      const event: LearnedEvent = { ...base(), kind: 'learned', itemIds: [...itemIds] };
      return enqueue(event, async () => {
        await storeStart();
        await deps.progress.appendEvent(event);
      });
    },
  };
}
