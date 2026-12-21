/** Every field of one item (docs/architecture.md §10.6; R25, R27, R31, R34, R35, R36, R49, R52.4). */
import type * as React from 'react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  isGrammar,
  isWord,
  type Category,
  type Item,
  type KanaItem,
  type KanjiItem,
  type LessonItem,
} from '../domain/items';
import type { ListLinkState } from './BrowseScreen';
import styles from './ItemDetailScreen.module.css';
import { useRepository } from './appContext';
import { isBrowsableCategory, meaningWithTransitivity, sourceLabel } from './itemText';
import { NotFoundScreen } from './NotFoundScreen';
import { RubyText } from './RubyText';
import { GrammarLearnCard } from './study/GrammarCard';
import { useKanjiLearned } from './study/useStudyData';
import { WrittenForm } from './WrittenForm';

type ItemState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly item: Item | null }
  | { readonly status: 'error'; readonly message: string };

const capitalised = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
const readings = (list: readonly string[]): string => (list.length === 0 ? '—' : list.join('、'));

function listSearchOf(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('listSearch' in state)) return '';
  const { listSearch } = state as ListLinkState;
  return typeof listSearch === 'string' && listSearch.startsWith('?') ? listSearch : '';
}

function Field({ term, children }: { readonly term: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className={styles.field}>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The glyph in a genkōyōshi square, the box learners write kanji in. */
function Square({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <span className={styles.square} lang="ja">
      {children}
    </span>
  );
}

function KanaFields({ item }: { readonly item: KanaItem }): React.JSX.Element {
  return (
    <>
      <Field term="Kana">
        <Square>{item.kana}</Square>
      </Field>
      <Field term="Rōmaji">{item.romaji}</Field>
      <Field term="Script">{capitalised(item.subtype)}</Field>
      <Field term="Group">{capitalised(item.group)}</Field>
    </>
  );
}

function KanjiFields({ item }: { readonly item: KanjiItem }): React.JSX.Element {
  return (
    <>
      <Field term="Kanji">
        <Square>{item.kanji}</Square>
      </Field>
      <Field term="Lesson">{item.lesson}</Field>
      <Field term="On'yomi">
        <span lang="ja">{readings(item.on)}</span>
      </Field>
      <Field term="Kun'yomi">
        <span lang="ja">{readings(item.kun)}</span>
      </Field>
      <Field term="Meanings">{item.meanings.join(', ')}</Field>
    </>
  );
}

function LessonFields({ item }: { readonly item: LessonItem }): React.JSX.Element {
  const isKanjiLearned = useKanjiLearned();
  return (
    <>
      <Field term="Written form">
        <span className={styles.written}>
          <WrittenForm segments={item.furigana} isLearned={isKanjiLearned} />
        </span>
      </Field>
      <Field term="Reading">
        <span lang="ja">{item.reading}</span>
      </Field>
      <Field term="Meanings">
        {item.meanings.map((m) => meaningWithTransitivity(m, item.transitivity)).join('; ')}
      </Field>
      {item.hints.length > 0 && <Field term="Hints">{item.hints.join('; ')}</Field>}
      <Field term="Type">{item.subtype === 'expression' ? 'Expression' : 'Word'}</Field>
      <Field term="Lesson">{item.lesson}</Field>
      <Field term="Source">{sourceLabel(item.source)}</Field>
      {item.example && (
        <Field term="Example">
          <span className={styles.example}>
            <RubyText segments={item.example.jp} />
          </span>
          <span className={styles.english}>{item.example.en}</span>
        </Field>
      )}
    </>
  );
}

const HEADINGS: Readonly<Record<Category, string>> = {
  kana: 'Kana',
  kanji: 'Kanji',
  lesson: 'Lessons item',
  reading: 'Reading',
};

function heading(item: Item): string {
  if (item.category !== 'lesson') return HEADINGS[item.category];
  if (item.subtype === 'grammar') return 'Grammar';
  return item.subtype === 'expression' ? 'Expression' : 'Word';
}

export function ItemDetailScreen(): React.JSX.Element {
  const { category, itemId } = useParams();
  if (!isBrowsableCategory(category) || itemId === undefined) return <NotFoundScreen />;
  // Keyed by the id: another item starts again from "Loading…".
  return <ItemDetail key={itemId} category={category} itemId={itemId} />;
}

function ItemDetail({ category, itemId }: { readonly category: Category; readonly itemId: string }): React.JSX.Element {
  const location = useLocation();
  const repository = useRepository();
  const [state, setState] = useState<ItemState>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    repository.getItem(itemId).then(
      (item) => {
        if (active) setState({ status: 'ready', item });
      },
      (error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, itemId]);

  const back = (
    <p>
      <Link to={`/browse/${category}${listSearchOf(location.state)}`} className={styles.back}>
        Back to the list
      </Link>
    </p>
  );

  if (state.status === 'loading') return <p>Loading…</p>;
  if (state.status === 'error') {
    return (
      <div className={styles.screen}>
        <p role="alert" className={styles.alert}>
          Could not read the stored content: {state.message}
        </p>
        {back}
      </div>
    );
  }
  const { item } = state;
  if (item === null || item.category !== category) {
    return (
      <div className={styles.screen}>
        <h1>Item not found.</h1>
        {back}
      </div>
    );
  }
  return (
    <div className={styles.screen}>
      {back}
      <h1 className={styles.title}>{heading(item)}</h1>
      {isGrammar(item) ? (
        <GrammarLearnCard item={item} />
      ) : (
        <dl className={styles.fields}>
          {item.category === 'kana' && <KanaFields item={item} />}
          {item.category === 'kanji' && <KanjiFields item={item} />}
          {isWord(item) && <LessonFields item={item} />}
        </dl>
      )}
    </div>
  );
}
