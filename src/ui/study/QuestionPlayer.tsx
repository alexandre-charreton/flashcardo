/** A question with its runner and, when timed, its bar (ADR-015). Revision, Quiz and Learning checks use it. */
import type * as React from 'react';
import type { Question } from '../../domain/questions';
import type { AnswerOutcome } from '../../domain/score';
import type { Clock } from '../../domain/types';
import { QuestionView } from './QuestionView';
import { TimerBar } from './TimerBar';
import { useQuestionRunner } from './useQuestionRunner';

export function QuestionPlayer({
  question,
  allowedMs,
  clock,
  isKanjiLearned,
  onAnswered,
  onNext,
}: {
  readonly question: Question;
  /** null = untimed. */
  readonly allowedMs: number | null;
  readonly clock: Clock;
  readonly isKanjiLearned: (kanji: string) => boolean;
  readonly onAnswered: (outcome: AnswerOutcome) => void;
  readonly onNext: () => void;
}): React.JSX.Element {
  const runner = useQuestionRunner({ question, allowedMs, clock, onAnswered, onNext });
  return (
    <>
      {allowedMs !== null && (
        <TimerBar
          allowedMs={allowedMs}
          startedAt={runner.startedAt}
          clock={clock}
          stopped={runner.state.kind === 'answered'}
        />
      )}
      <QuestionView
        question={question}
        isKanjiLearned={isKanjiLearned}
        state={runner.state}
        onChoose={runner.choose}
        onContinue={runner.next}
      />
    </>
  );
}
