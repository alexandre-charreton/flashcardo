/** A category tile on Home (R1–R4, R51; docs/architecture.md §13.3). */
import type * as React from 'react';
import { useId } from 'react';
import { Link } from 'react-router';
import { readingSummary } from '../domain/reading';
import { useAppServices } from './appContext';
import styles from './CategoryTile.module.css';
import { CATEGORY_LABELS } from './itemText';
import { useReadingData } from './reading/useReadingData';
import { timeAgo } from './timeAgo';

export interface TileStatus {
  readonly known: number;
  readonly total: number;
  readonly lastActivity: number | null;
}

type StudyCategory = 'kana' | 'kanji' | 'lesson';

/** The character each category is about, set in a writing square. */
const MARKS: Readonly<Record<StudyCategory | 'reading', string>> = {
  kana: 'あ',
  kanji: '字',
  lesson: '語',
  reading: '読',
};

const MODES = [
  ['learn', 'Learn'],
  ['revise', 'Revise'],
  ['quiz', 'Quiz'],
] as const;

function Frame({
  mark,
  name,
  children,
  actions,
}: {
  readonly mark: string;
  readonly name: string;
  readonly children: React.ReactNode;
  readonly actions: React.ReactNode;
}): React.JSX.Element {
  const id = useId();
  return (
    <li className={styles.item}>
      <article className={styles.tile} aria-labelledby={id}>
        <span className={styles.mark} lang="ja" aria-hidden="true">
          {mark}
        </span>
        <h2 id={id} className={styles.name}>
          {name}
        </h2>
        <div className={styles.body}>{children}</div>
        <div className={styles.actions}>{actions}</div>
      </article>
    </li>
  );
}

function Meter({ name, known, total }: { readonly name: string; readonly known: number; readonly total: number }) {
  const share = total === 0 ? 0 : (known / total) * 100;
  return (
    <>
      <p className={styles.count}>
        {known} / {total} known
      </p>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={`${name} known`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={known}
      >
        <div className={styles.fill} style={{ width: `${share}%` }} />
      </div>
    </>
  );
}

export function CategoryTile({
  category,
  status,
  hasContent,
  now,
}: {
  readonly category: StudyCategory;
  readonly status: TileStatus;
  readonly hasContent: boolean;
  readonly now: number;
}): React.JSX.Element {
  const name = CATEGORY_LABELS[category];
  return (
    <Frame
      mark={MARKS[category]}
      name={name}
      actions={
        hasContent ? (
          MODES.map(([mode, label]) => (
            <Link
              key={mode}
              to={`/${mode}/${category}`}
              aria-label={`${label} ${name}`}
              className={mode === 'learn' ? styles.primary : styles.secondary}
            >
              {label}
            </Link>
          ))
        ) : (
          <Link to="/import" className={styles.secondary}>
            Import content pack
          </Link>
        )
      }
    >
      <Meter name={name} known={status.known} total={status.total} />
      <p className={styles.when}>Last activity: {timeAgo(now, status.lastActivity)}</p>
      {!hasContent && <p className={styles.empty}>Import a content pack to study {name}.</p>}
    </Frame>
  );
}

/** R42, R51: known / total, the bar, the last activity, "New reading" and "Redo" (disabled with no done reading). */
export function ReadingTile(): React.JSX.Element {
  const { clock } = useAppServices();
  const data = useReadingData();
  const name = CATEGORY_LABELS.reading;
  if (data.status !== 'ready') {
    return (
      <Frame mark={MARKS.reading} name={name} actions={null}>
        {data.status === 'error' ? (
          <p role="alert" className={styles.empty}>
            Could not read the readings: {data.message}
          </p>
        ) : (
          <p>Loading…</p>
        )}
      </Frame>
    );
  }
  const summary = readingSummary(data.states);
  const hasContent = summary.total > 0;
  return (
    <Frame
      mark={MARKS.reading}
      name={name}
      actions={
        hasContent ? (
          <>
            <Link to="/reading/next" className={styles.primary}>
              New reading
            </Link>
            {summary.done.length > 0 ? (
              <Link to="/reading/redo" className={styles.secondary}>
                Redo
              </Link>
            ) : (
              <button type="button" className={styles.secondary} disabled>
                Redo
              </button>
            )}
          </>
        ) : (
          <Link to="/import" className={styles.secondary}>
            Import content pack
          </Link>
        )
      }
    >
      <Meter name={name} known={summary.known} total={summary.total} />
      <p className={styles.when}>Last activity: {timeAgo(clock.now(), summary.lastActivity)}</p>
      {!hasContent && <p className={styles.empty}>Import a content pack to study {name}.</p>}
    </Frame>
  );
}
