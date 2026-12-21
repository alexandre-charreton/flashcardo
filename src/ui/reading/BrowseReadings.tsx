/** Browse → Reading (R2, ADR-019 §4): every reading in Genki order with its state. Unlocked ones link to their screen. */
import type * as React from 'react';
import { Link } from 'react-router';
import type { ReadingState } from '../../domain/reading';
import browseStyles from '../BrowseScreen.module.css';
import { itemCount } from '../itemText';
import { lockText } from './lockText';
import styles from './Reading.module.css';
import { useReadingData } from './useReadingData';

/** 'Lesson 1: New', 'Lesson 1: 80 %, known', or what a locked reading still needs. */
function stateText(state: ReadingState, lesson: number): string {
  if (state.state === 'locked') return lockText(lesson, state.left);
  const text = state.state === 'new' ? 'New' : `${String(state.percent)} %${state.known ? ', known' : ''}`;
  return `Lesson ${String(lesson)}: ${text}`;
}

export function BrowseReadings(): React.JSX.Element {
  const data = useReadingData();
  if (data.status === 'loading') return <p>Loading…</p>;
  if (data.status === 'error') {
    return (
      <p role="alert" className={browseStyles.alert}>
        Could not read the stored content: {data.message}
      </p>
    );
  }
  if (data.summaries.length === 0) {
    return (
      <p className={browseStyles.empty}>
        Import a content pack to see these items. <Link to="/import">Import</Link>
      </p>
    );
  }
  const states = new Map(data.states.map((s) => [s.id, s] as const));
  return (
    <>
      <div className={browseStyles.toolbar}>
        <p className={browseStyles.count}>{itemCount(data.summaries.length)}</p>
      </div>
      <ul aria-label="Readings" className={styles.list}>
        {data.summaries.map((row) => {
          const state = states.get(row.id);
          if (state === undefined) return null;
          const content = (
            <>
              <span className={styles.rowTitle}>{row.title}</span>
              <span className={styles.rowState}>{stateText(state, row.lesson)}</span>
            </>
          );
          return (
            <li key={row.id}>
              {state.state === 'locked' ? (
                <div className={styles.row}>{content}</div>
              ) : (
                <Link to={`/reading/${encodeURIComponent(row.id)}`} className={styles.row}>
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
