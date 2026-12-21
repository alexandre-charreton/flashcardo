/** Builds progress event logs for tests: ids e0001…, one second apart, device "pc" unless given. */
import type { ProgressEvent, SessionMode } from '../../src/domain/events';
import type { Category } from '../../src/domain/items';
import type { AnswerOutcome } from '../../src/domain/score';

export class EventLog {
  readonly events: ProgressEvent[] = [];
  private n = 0;
  private sessions = 0;
  ts: number;

  constructor(start = 1_000_000) {
    this.ts = start;
  }

  private base(device = 'pc'): { id: string; ts: number; device: string } {
    this.n += 1;
    this.ts += 1000;
    return { id: `e${String(this.n).padStart(4, '0')}`, ts: this.ts, device };
  }

  start(category: Category, mode: SessionMode): string {
    this.sessions += 1;
    const sessionId = `s${this.sessions}`;
    this.events.push({ ...this.base(), kind: 'sessionStarted', sessionId, category, mode });
    return sessionId;
  }

  /** `cue`: the grammar cue that was asked (ADR-021 §2); absent for other items. */
  answer(sessionId: string, itemId: string, outcome: AnswerOutcome, cue?: number): this {
    this.events.push({
      ...this.base(),
      kind: 'answer',
      sessionId,
      itemId,
      outcome,
      ...(cue === undefined ? {} : { cue }),
    });
    return this;
  }

  learned(sessionId: string, itemIds: readonly string[]): this {
    this.events.push({ ...this.base(), kind: 'learned', sessionId, itemIds });
    return this;
  }

  /** A score set by hand (ADR-022); null: not learned. */
  scoreSet(itemIds: readonly string[], score: number | null): this {
    this.events.push({ ...this.base(), kind: 'scoreSet', itemIds, score });
    return this;
  }

  /** A Learning session that reaches its result screen. */
  learn(category: Category, itemIds: readonly string[]): string {
    const sessionId = this.start(category, 'learn');
    for (const id of itemIds) this.answer(sessionId, id, 'correct');
    this.learned(sessionId, itemIds);
    return sessionId;
  }

  /** A Revision or Quiz session with the given answers. */
  practice(
    category: Category,
    mode: 'revise' | 'quiz',
    answers: readonly (readonly [string, AnswerOutcome])[],
  ): string {
    const sessionId = this.start(category, mode);
    for (const [itemId, outcome] of answers) this.answer(sessionId, itemId, outcome);
    return sessionId;
  }
}
