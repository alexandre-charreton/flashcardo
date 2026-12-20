/** Home (docs/architecture.md §10.6): the Phase 1 title and the content-pack status. */
import type * as React from 'react';
import { Link } from 'react-router';
import styles from './HomeScreen.module.css';
import { utcDay } from './packSummary';
import { usePackInfo } from './usePackInfo';

function ContentStatus(): React.JSX.Element {
  const state = usePackInfo();
  if (state.status === 'loading') return <p>Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the stored content: {state.message}
      </p>
    );
  }
  const { info } = state;
  if (!info) {
    return (
      <>
        <p>No content pack imported yet.</p>
        <p className={styles.links}>
          <Link to="/import">Import content pack</Link>
          <Link to="/browse/kana">Browse items</Link>
        </p>
      </>
    );
  }
  return (
    <>
      <p>
        Content pack: {info.kanjiCount} kanji, {info.lessonCount} Lessons items · built {utcDay(info.builtAt)}
      </p>
      <p className={styles.links}>
        <Link to="/browse/kana">Browse items</Link>
        <Link to="/import">Import another pack</Link>
      </p>
    </>
  );
}

export function HomeScreen(): React.JSX.Element {
  return (
    <>
      <h1 className={styles.title}>Hello Flashcardo</h1>
      <section aria-labelledby="content-heading" className={styles.content}>
        <h2 id="content-heading">Content</h2>
        <ContentStatus />
      </section>
    </>
  );
}
