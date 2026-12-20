/** Home (docs/architecture.md §10.6, §13.3): the four category tiles (R1–R4, R51) and the content-pack status. */
import type * as React from 'react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { categoryStatus } from '../domain/progress';
import { useAppServices, useRepository } from './appContext';
import { CategoryTile, ReadingTile } from './CategoryTile';
import styles from './HomeScreen.module.css';
import { utcDay } from './packSummary';
import { useStudyData } from './study/useStudyData';
import { SyncStatusLine } from './SyncStatusLine';
import { usePackInfo } from './usePackInfo';
import { useSyncRevision } from './useSync';

const STUDY_CATEGORIES = ['kana', 'kanji', 'lesson'] as const;
type StudyCategory = (typeof STUDY_CATEGORIES)[number];
type IdLists = Readonly<Record<StudyCategory, readonly string[]>>;

type IdsState =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly message: string }
  | { readonly status: 'ready'; readonly ids: IdLists };

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function useCategoryIds(): IdsState {
  const repository = useRepository();
  const revision = useSyncRevision();
  const [state, setState] = useState<IdsState>({ status: 'loading' });
  useEffect(() => {
    let active = true;
    Promise.all(STUDY_CATEGORIES.map((c) => repository.listItemIds(c))).then(
      ([kana = [], kanji = [], lesson = []]) => {
        if (active) setState({ status: 'ready', ids: { kana, kanji, lesson } });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: messageOf(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, revision]);
  return state;
}

function Tiles(): React.JSX.Element {
  const { clock } = useAppServices();
  const ids = useCategoryIds();
  const study = useStudyData();
  if (study.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read your progress: {study.message}
      </p>
    );
  }
  if (ids.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the stored content: {ids.message}
      </p>
    );
  }
  if (study.status === 'loading' || ids.status === 'loading') return <p>Loading…</p>;
  const now = clock.now();
  return (
    <ul aria-label="Categories" className={styles.tiles}>
      {STUDY_CATEGORIES.map((category) => {
        const { known, total } = categoryStatus(study.progress, ids.ids[category]);
        return (
          <CategoryTile
            key={category}
            category={category}
            status={{ known, total, lastActivity: study.progress.lastActivity.get(category) ?? null }}
            hasContent={total > 0}
            now={now}
          />
        );
      })}
      <ReadingTile />
    </ul>
  );
}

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
      <SyncStatusLine />
      <Tiles />
      <section aria-labelledby="content-heading" className={styles.content}>
        <h2 id="content-heading">Content</h2>
        <ContentStatus />
      </section>
    </>
  );
}
