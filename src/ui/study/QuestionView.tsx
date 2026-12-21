/** One multiple-choice question and its feedback (R19–R21, R25, R27, R34–R37, R47; ADR-015 §3). */
import type * as React from 'react';
import { useEffect, useId } from 'react';
import type { Question } from '../../domain/questions';
import { RichText, richTextClass } from '../RichText';
import { FaceView } from './FaceView';
import { FEEDBACK_TEXT, instructionOf, outcomeOf } from './feedback';
import styles from './Study.module.css';
import type { AnswerState } from './useQuestionRunner';

type Result = 'correct' | 'wrong' | 'answer' | undefined;

function resultOf(index: number, question: Question, state: AnswerState): Result {
  if (state.kind !== 'answered') return undefined;
  const right = question.correctIndexes.includes(index);
  if (index === state.chosenIndex) return right ? 'correct' : 'wrong';
  return right ? 'answer' : undefined;
}

export function QuestionView({
  question,
  isKanjiLearned,
  state,
  onChoose,
  onContinue,
}: {
  readonly question: Question;
  readonly isKanjiLearned: (kanji: string) => boolean;
  readonly state: AnswerState;
  readonly onChoose: (index: number) => void;
  readonly onContinue: () => void;
}): React.JSX.Element {
  const id = useId();
  const outcome = state.kind === 'answered' ? outcomeOf(question, state.chosenIndex) : null;
  const waiting = outcome === 'wrong' || outcome === 'timeout';

  // PC use: keys 1–4 answer, Enter or Space continues.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (state.kind === 'open' && /^[1-9]$/.test(event.key)) {
        const index = Number(event.key) - 1;
        if (index < question.options.length) {
          event.preventDefault();
          onChoose(index);
        }
      } else if (waiting && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        onContinue();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
    };
  }, [state.kind, waiting, question.options.length, onChoose, onContinue]);

  const describedBy: Readonly<Record<Exclude<Result, undefined>, string>> = {
    correct: `${id}-correct`,
    wrong: `${id}-wrong`,
    answer: `${id}-answer`,
  };

  // A grammar page's own instruction (ADR-021 §5) replaces the general one. A long one scrolls in its box, so the cue and
  // the first options are on screen while the time runs; it takes the focus so that the keyboard can scroll it.
  const pageInstruction =
    question.instruction !== undefined && question.instruction.length > 0 ? question.instruction : null;
  const images = question.images ?? {};
  return (
    <section className={styles.question} aria-label="Question" data-format={question.format}>
      {pageInstruction ? (
        <section
          className={`${richTextClass} ${styles.pageInstruction}`}
          aria-label="Instruction"
          tabIndex={0}
          lang="ja"
          data-testid="instruction"
        >
          <RichText nodes={pageInstruction} images={images} />
        </section>
      ) : (
        <p className={styles.instruction}>{instructionOf(question.format)}</p>
      )}
      <div className={styles.prompt} data-testid="prompt">
        <FaceView face={question.prompt} isKanjiLearned={isKanjiLearned} role="prompt" images={images} />
      </div>
      {question.hints.length > 0 && <p className={styles.hint}>Hint: {question.hints.join('; ')}</p>}
      <ol className={styles.options} aria-label="Options">
        {question.options.map((option, index) => {
          const result = resultOf(index, question, state);
          return (
            <li key={option.itemId + String(index)}>
              <button
                type="button"
                className={styles.option}
                data-key={index + 1}
                data-result={result}
                aria-describedby={result ? describedBy[result] : undefined}
                disabled={state.kind === 'answered'}
                onClick={() => {
                  onChoose(index);
                }}
              >
                <FaceView face={option.face} isKanjiLearned={isKanjiLearned} role="option" images={images} />
              </button>
            </li>
          );
        })}
      </ol>
      <span hidden>
        <span id={describedBy.correct}>Your answer is correct.</span>
        <span id={describedBy.wrong}>Your answer is wrong.</span>
        <span id={describedBy.answer}>The correct answer.</span>
      </span>
      <div className={styles.feedback}>
        <p role="status" className={styles.status} data-outcome={outcome ?? undefined}>
          {outcome ? FEEDBACK_TEXT[outcome] : ''}
        </p>
        {waiting && (
          <button type="button" className={styles.continue} onClick={onContinue} autoFocus>
            Continue
          </button>
        )}
      </div>
    </section>
  );
}
