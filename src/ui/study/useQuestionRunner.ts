/** One question's life: open → answered (by a choice or the time-out) → next (ADR-015 §1–2, R47). */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Question } from '../../domain/questions';
import type { AnswerOutcome } from '../../domain/score';
import type { Clock } from '../../domain/types';
import { autoAdvanceMs, outcomeOf } from './feedback';

export type AnswerState =
  { readonly kind: 'open' } | { readonly kind: 'answered'; readonly chosenIndex: number | null };

export interface QuestionRunnerOptions {
  readonly question: Question;
  /** null = untimed (Learning checks, R48.2). */
  readonly allowedMs: number | null;
  readonly clock: Clock;
  /** Called once per question. */
  readonly onAnswered: (outcome: AnswerOutcome) => void;
  /** Called once per question, after the feedback. */
  readonly onNext: () => void;
}

/** Mount one runner per question (the caller keys it by question). */
export function useQuestionRunner({ question, allowedMs, clock, onAnswered, onNext }: QuestionRunnerOptions): {
  readonly state: AnswerState;
  readonly startedAt: number;
  readonly choose: (index: number) => void;
  readonly next: () => void;
} {
  const [startedAt] = useState(() => clock.now());
  const [state, setState] = useState<AnswerState>({ kind: 'open' });
  const answered = useRef(false);
  const moved = useRef(false);
  const callbacks = useRef({ onAnswered, onNext });
  useEffect(() => {
    callbacks.current = { onAnswered, onNext };
  });

  const answer = useCallback(
    (chosenIndex: number | null) => {
      if (answered.current) return;
      answered.current = true;
      setState({ kind: 'answered', chosenIndex });
      callbacks.current.onAnswered(outcomeOf(question, chosenIndex));
    },
    [question],
  );

  const next = useCallback(() => {
    if (!answered.current || moved.current) return;
    moved.current = true;
    callbacks.current.onNext();
  }, []);

  // The time-out: one timer, cleared by an answer (R15, R47.3).
  useEffect(() => {
    if (allowedMs === null || state.kind !== 'open') return;
    const id = setTimeout(
      () => {
        answer(null);
      },
      Math.max(0, startedAt + allowedMs - clock.now()),
    );
    return () => {
      clearTimeout(id);
    };
  }, [allowedMs, state.kind, startedAt, clock, answer]);

  // R47.1: a correct answer moves on by itself.
  useEffect(() => {
    if (state.kind !== 'answered') return;
    const delay = autoAdvanceMs(outcomeOf(question, state.chosenIndex));
    if (delay === null) return;
    const id = setTimeout(next, delay);
    return () => {
      clearTimeout(id);
    };
  }, [state, question, next]);

  return { state, startedAt, choose: answer, next };
}
