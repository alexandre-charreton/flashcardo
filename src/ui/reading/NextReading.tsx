/** `#/reading/next` (R42, ADR-019 §4): opens the first unlocked reading without a finished attempt, in Genki order.
 *  With none, it says what the next locked reading still needs, or that every reading is done. */
import type * as React from 'react';
import { Link, Navigate } from 'react-router';
import { readingSummary } from '../../domain/reading';
import { lockText } from './lockText';
import styles from './Reading.module.css';
import { useReadingData } from './useReadingData';

export function NextReading(): React.JSX.Element {
  const data = useReadingData();
  if (data.status === 'loading') return <p>Loading…</p>;
  if (data.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the readings: {data.message}
      </p>
    );
  }
  const summary = readingSummary(data.states);
  if (summary.next !== null) return <Navigate to={`/reading/${encodeURIComponent(summary.next.id)}`} replace />;
  const locked = summary.nextLocked;
  const lesson = locked === null ? undefined : data.summaries.find((r) => r.id === locked.id)?.lesson;
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>No new reading yet</h1>
      {summary.total === 0 ? (
        <p>
          Import a content pack to read. <Link to="/import">Import</Link>
        </p>
      ) : locked !== null && locked.state === 'locked' && lesson !== undefined ? (
        <>
          <p>The next reading opens when you have learned its items.</p>
          <p className={styles.locked}>{lockText(lesson, locked.left)}</p>
        </>
      ) : (
        <>
          <p>You have done every reading.</p>
          <p>
            <Link to="/reading/redo">Redo a reading</Link>
          </p>
        </>
      )}
      <p>
        <Link to="/">Go to the home page</Link>
      </p>
    </div>
  );
}
