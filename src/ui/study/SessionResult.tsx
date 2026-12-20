/** The result screen of a Revision or Quiz session (R13–R15; docs/architecture.md §13.3). */
import type * as React from 'react';
import { Link } from 'react-router';
import type { Item } from '../../domain/items';
import type { AnswerOutcome } from '../../domain/score';
import { itemLabel } from './itemLabel';
import styles from './Session.module.css';

export interface AskedResult {
  readonly itemId: string;
  readonly outcome: AnswerOutcome;
  readonly scoreBefore: number;
  readonly scoreAfter: number;
}

const OUTCOME_TEXT: Readonly<Record<AnswerOutcome, string>> = {
  correct: 'Correct',
  wrong: 'Wrong',
  timeout: 'Time out',
};

export function SessionResult({
  mode,
  results,
  items,
  onAgain,
}: {
  readonly mode: 'revise' | 'quiz';
  readonly results: readonly AskedResult[];
  readonly items: ReadonlyMap<string, Item>;
  readonly onAgain: () => void;
}): React.JSX.Element {
  const correct = results.filter((r) => r.outcome === 'correct').length;
  return (
    <div className={styles.screen}>
      <h1>{mode === 'quiz' ? 'Quiz finished' : 'Revision finished'}</h1>
      <p className={styles.summary}>
        {correct} of {results.length} correct
      </p>
      {mode === 'revise' && <p className={styles.note}>Revision does not change scores.</p>}
      <ol aria-label="Answers" className={styles.results}>
        {results.map((r) => {
          const item = items.get(r.itemId);
          const label = item ? itemLabel(item) : { jp: r.itemId, gloss: '' };
          return (
            <li key={r.itemId} className={styles.result} data-outcome={r.outcome}>
              <span lang="ja" className={styles.resultJp}>
                {label.jp}
              </span>
              <span className={styles.resultGloss}>{label.gloss}</span>
              <span className={styles.resultOutcome}>{OUTCOME_TEXT[r.outcome]}</span>
              {mode === 'quiz' && (
                <span className={styles.resultScore}>
                  Score {r.scoreBefore} → {r.scoreAfter}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className={styles.actions}>
        <button type="button" className={styles.primary} onClick={onAgain}>
          Again
        </button>
        <Link to="/" className={styles.secondary}>
          Home
        </Link>
      </p>
    </div>
  );
}
