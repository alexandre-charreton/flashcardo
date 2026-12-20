/** `#/reading/redo` (R42, ADR-019 §4): the readings with a finished attempt, in Genki order, with their latest %. */
import type * as React from 'react';
import { Link } from 'react-router';
import { readingSummary } from '../../domain/reading';
import styles from './Reading.module.css';
import { useReadingData } from './useReadingData';

export function RedoList(): React.JSX.Element {
  const data = useReadingData();
  if (data.status === 'loading') return <p>Loading…</p>;
  if (data.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the readings: {data.message}
      </p>
    );
  }
  const titles = new Map(data.summaries.map((r) => [r.id, r] as const));
  const done = readingSummary(data.states).done;
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>Redo a reading</h1>
      {done.length === 0 ? (
        <p>No reading has a finished attempt yet.</p>
      ) : (
        <ul aria-label="Done readings" className={styles.list}>
          {done.map((state) => {
            const row = titles.get(state.id);
            return (
              <li key={state.id}>
                <Link to={`/reading/${encodeURIComponent(state.id)}`} className={styles.row}>
                  <span className={styles.rowTitle}>{row?.title ?? state.id}</span>
                  <span className={styles.rowState}>
                    Lesson {row?.lesson ?? '?'}, {state.percent} %
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </div>
  );
}
