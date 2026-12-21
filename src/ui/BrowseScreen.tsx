/** Item browser (docs/architecture.md §10.6; R1, R25, R26, R28, R29, R31). */
import type * as React from 'react';
import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useParams, useSearchParams } from 'react-router';
import {
  LESSON_MAX,
  LESSON_MIN,
  type Category,
  type GrammarItem,
  type Item,
  type KanjiItem,
  type LessonItem,
} from '../domain/items';
import styles from './BrowseScreen.module.css';
import { useRepository } from './appContext';
import { CATEGORY_LABELS, isBrowsableCategory, itemCount, itemPath, meaningWithTransitivity } from './itemText';
import { KanaChart } from './KanaChart';
import { BrowseReadings } from './reading/BrowseReadings';
import { NotFoundScreen } from './NotFoundScreen';
import { useItemPages } from './useItemPages';
import { usePackInfo } from './usePackInfo';
import { useKanjiLearned } from './study/useStudyData';
import { WrittenForm } from './WrittenForm';

const CATEGORIES: readonly Category[] = ['kana', 'kanji', 'lesson', 'reading'];
/** The kana have their own chart (KanaChart.tsx). */
type ListItem = KanjiItem | LessonItem | GrammarItem;
const isListItem = (item: Item): item is ListItem => item.category !== 'kana';
const ROW_CLASS: Readonly<Record<ListItem['category'], string | undefined>> = {
  kanji: styles.row,
  lesson: [styles.row, styles.wordRow].join(' '),
};

/** `?lesson=n` as a lesson number, or undefined (absent or not a lesson). */
function lessonParam(value: string | null): number | undefined {
  if (value === null || !/^\d+$/.test(value)) return undefined;
  const n = Number(value);
  return n >= LESSON_MIN && n <= LESSON_MAX ? n : undefined;
}

/** What the detail page needs to come back to this list (with its lesson filter). */
export interface ListLinkState {
  readonly listSearch: string;
}

function Row({
  item,
  isKanjiLearned,
}: {
  readonly item: ListItem;
  readonly isKanjiLearned: (kanji: string) => boolean;
}): React.JSX.Element {
  const { search } = useLocation();
  const state: ListLinkState = { listSearch: search };
  let content: React.JSX.Element;
  if (item.category === 'kanji') {
    content = (
      <>
        <span className={styles.glyph} lang="ja">
          {item.kanji}
        </span>
        <span className={styles.text}>{item.meanings.join(', ')}</span>
        <span className={styles.lessonNo}>L{item.lesson}</span>
      </>
    );
  } else if (item.subtype === 'grammar') {
    // ADR-021 §7. The book page tells apart the exercises that share a grammar point, and so a title.
    content = (
      <>
        <span className={styles.word} lang="ja">
          {item.title}
        </span>
        <span className={styles.text}>
          {item.ref !== '' && <span className={styles.reading}>{item.ref}</span>}
          <span className={styles.tag}>grammar</span>
        </span>
        <span className={styles.lessonNo}>L{item.lesson}</span>
      </>
    );
  } else {
    content = (
      <>
        <span className={styles.word}>
          <WrittenForm segments={item.furigana} isLearned={isKanjiLearned} />
        </span>
        <span className={styles.text}>
          {item.reading !== item.written && (
            <span className={styles.reading} lang="ja">
              {item.reading}
            </span>
          )}
          <span>{item.meanings.map((m) => meaningWithTransitivity(m, item.transitivity)).join('; ')}</span>
          {item.subtype === 'expression' && <span className={styles.tag}>expression</span>}
        </span>
        <span className={styles.lessonNo}>L{item.lesson}</span>
      </>
    );
  }
  return (
    <li>
      <Link to={itemPath(item)} state={state} className={ROW_CLASS[item.category]}>
        {content}
      </Link>
    </li>
  );
}

function LessonFilter({
  category,
  lesson,
}: {
  readonly category: 'kanji' | 'lesson';
  readonly lesson: number | undefined;
}): React.JSX.Element {
  const repository = useRepository();
  const [, setSearchParams] = useSearchParams();
  const [lessons, setLessons] = useState<readonly number[]>([]);
  useEffect(() => {
    let active = true;
    repository.lessonsOf(category).then(
      (list) => {
        if (active) setLessons(list);
      },
      () => {
        // The list itself reports storage errors; the filter then offers "All lessons" only.
      },
    );
    return () => {
      active = false;
    };
  }, [repository, category]);
  return (
    <label className={styles.filter}>
      <span>Lesson</span>
      <select
        value={lesson === undefined ? '' : String(lesson)}
        onChange={(event) => {
          setSearchParams(event.target.value === '' ? {} : { lesson: event.target.value });
        }}
      >
        <option value="">All lessons</option>
        {lessons.map((n) => (
          <option key={n} value={String(n)}>
            Lesson {n}
          </option>
        ))}
      </select>
    </label>
  );
}

function ItemList({
  category,
  lesson,
}: {
  readonly category: 'kanji' | 'lesson';
  readonly lesson: number | undefined;
}): React.JSX.Element {
  const { state, showMore } = useItemPages(category, lesson);
  const isKanjiLearned = useKanjiLearned();
  return (
    <>
      <div className={styles.toolbar}>
        <p className={styles.count}>{state.status === 'ready' ? itemCount(state.total) : ' '}</p>
        <LessonFilter category={category} lesson={lesson} />
      </div>
      {state.status === 'loading' && <p>Loading…</p>}
      {state.status === 'error' && (
        <p role="alert" className={styles.alert}>
          Could not read the stored content: {state.message}
        </p>
      )}
      {state.status === 'ready' && (
        <>
          <ul aria-label="Items" className={styles.list}>
            {state.items.filter(isListItem).map((item) => (
              <Row key={item.id} item={item} isKanjiLearned={isKanjiLearned} />
            ))}
          </ul>
          {state.items.length < state.total && (
            <button type="button" className={styles.more} disabled={state.loadingMore} onClick={showMore}>
              Show more
            </button>
          )}
        </>
      )}
    </>
  );
}

function StoredItems({ category }: { readonly category: 'kanji' | 'lesson' }): React.JSX.Element {
  const pack = usePackInfo();
  const [searchParams] = useSearchParams();
  if (pack.status === 'loading') return <p>Loading…</p>;
  if (pack.status === 'error') {
    return (
      <p role="alert" className={styles.alert}>
        Could not read the stored content: {pack.message}
      </p>
    );
  }
  if (pack.info === null) {
    return (
      <p className={styles.empty}>
        Import a content pack to see these items. <Link to="/import">Import</Link>
      </p>
    );
  }
  return <ItemList category={category} lesson={lessonParam(searchParams.get('lesson'))} />;
}

export function BrowseScreen(): React.JSX.Element {
  const { category } = useParams();
  if (!isBrowsableCategory(category)) return <NotFoundScreen />;
  return (
    <div className={styles.screen}>
      <h1 className={styles.title}>Browse</h1>
      <nav aria-label="Categories" className={styles.tabs}>
        {CATEGORIES.map((c) => (
          <NavLink key={c} to={`/browse/${c}`} className={styles.tab}>
            {CATEGORY_LABELS[c]}
          </NavLink>
        ))}
      </nav>
      {category === 'kana' && <KanaChart />}
      {(category === 'kanji' || category === 'lesson') && <StoredItems key={category} category={category} />}
      {category === 'reading' && <BrowseReadings />}
    </div>
  );
}
