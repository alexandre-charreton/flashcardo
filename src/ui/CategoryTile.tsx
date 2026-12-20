/** A category tile on Home (R1–R4, R51; docs/architecture.md §13.3). */
import type * as React from 'react';
import { useId } from 'react';
import { Link } from 'react-router';
import styles from './CategoryTile.module.css';
import { CATEGORY_LABELS } from './itemText';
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

/** R1: Reading is shown; its content and buttons (R42) come with the readings (Phase 6). */
export function ReadingTile(): React.JSX.Element {
  return (
    <Frame
      mark={MARKS.reading}
      name={CATEGORY_LABELS.reading}
      actions={
        <>
          <button type="button" className={styles.secondary} disabled>
            New reading
          </button>
          <button type="button" className={styles.secondary} disabled>
            Redo
          </button>
        </>
      }
    >
      <p className={styles.empty}>Readings come in a later version.</p>
      <p className={styles.when}>Last activity: Never</p>
    </Frame>
  );
}
