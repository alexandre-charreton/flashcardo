/** Makes and stores the events of one session as they happen (ADR-014 §3, R44, R48.3). */
import type { ProgressRepository } from '../../data/progressRepository';
import type { AnswerEvent, LearnedEvent, SessionMode, SessionStartedEvent } from '../../domain/events';
import type { Category } from '../../domain/items';
import type { AnswerOutcome } from '../../domain/score';
import type { Clock } from '../../domain/types';

export interface RecorderDeps {
  readonly progress: ProgressRepository;
  readonly clock: Clock;
  readonly newId: () => string;
  readonly device: string;
}

export interface SessionRecorder {
  readonly sessionId: string;
  start(): Promise<SessionStartedEvent>;
  answer(itemId: string, outcome: AnswerOutcome): Promise<AnswerEvent>;
  learned(itemIds: readonly string[]): Promise<LearnedEvent>;
}

export function createSessionRecorder(deps: RecorderDeps, category: Category, mode: SessionMode): SessionRecorder {
  const sessionId = deps.newId();
  const base = () => ({ id: deps.newId(), ts: deps.clock.now(), device: deps.device, sessionId });
  const store = async <E extends SessionStartedEvent | AnswerEvent | LearnedEvent>(event: E): Promise<E> => {
    await deps.progress.appendEvent(event);
    return event;
  };
  return {
    sessionId,
    start: () => store({ ...base(), kind: 'sessionStarted', category, mode }),
    answer: (itemId, outcome) => store({ ...base(), kind: 'answer', itemId, outcome }),
    learned: (itemIds) => store({ ...base(), kind: 'learned', itemIds: [...itemIds] }),
  };
}
