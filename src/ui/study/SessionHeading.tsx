/** The `h1` of a session's cards, questions and messages. Screen readers read it; it takes no room on the screen. The
 *  result screens show their own. */
import type * as React from 'react';
import type { SessionMode } from '../../domain/events';
import { CATEGORY_LABELS } from '../itemText';
import styles from './Session.module.css';
import type { StudyCategory } from './useSessionSetup';

/** As on the Home tiles. */
const ACTIVITY: Readonly<Record<SessionMode, string>> = { learn: 'Learn', revise: 'Revise', quiz: 'Quiz' };

export function SessionHeading({
  mode,
  category,
}: {
  readonly mode: SessionMode;
  readonly category: StudyCategory;
}): React.JSX.Element {
  return (
    <h1 className={styles.heading}>
      {ACTIVITY[mode]} {CATEGORY_LABELS[category]}
    </h1>
  );
}
