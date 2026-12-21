/** A Learn card (R52.1–3, R49, R36; docs/architecture.md §13.3). */
import type * as React from 'react';
import { isGrammar, isWord, type Item, type KanaItem, type KanjiItem, type LessonItem } from '../../domain/items';
import { meaningWithTransitivity } from '../itemText';
import { RubyText } from '../RubyText';
import { WrittenForm } from '../WrittenForm';
import { GrammarLearnCard } from './GrammarCard';
import styles from './Learn.module.css';

function Field({ term, children }: { readonly term: string; readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className={styles.field}>
      <dt>{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const readingList = (list: readonly string[]): string => (list.length === 0 ? '—' : list.join('、'));

function Glyph({ children }: { readonly children: string }): React.JSX.Element {
  return (
    <span className={styles.glyph} lang="ja" data-testid="card-glyph">
      {children}
    </span>
  );
}

function KanaCard({ item }: { readonly item: KanaItem }): React.JSX.Element {
  return (
    <>
      <Glyph>{item.kana}</Glyph>
      <dl className={styles.fields}>
        <Field term="Rōmaji">{item.romaji}</Field>
      </dl>
    </>
  );
}

function KanjiCard({ item }: { readonly item: KanjiItem }): React.JSX.Element {
  return (
    <>
      <Glyph>{item.kanji}</Glyph>
      <dl className={styles.fields}>
        <Field term="Meaning">{item.meanings.join(', ')}</Field>
        <Field term="On">
          <span lang="ja">{readingList(item.on)}</span>
        </Field>
        <Field term="Kun">
          <span lang="ja">{readingList(item.kun)}</span>
        </Field>
        <Field term="Lesson">{item.lesson}</Field>
      </dl>
    </>
  );
}

function WordCard({
  item,
  isKanjiLearned,
}: {
  readonly item: LessonItem;
  readonly isKanjiLearned: (kanji: string) => boolean;
}): React.JSX.Element {
  return (
    <>
      <span className={styles.written} data-testid="card-written">
        <WrittenForm segments={item.furigana} isLearned={isKanjiLearned} />
      </span>
      {item.subtype === 'expression' && <span className={styles.label}>expression</span>}
      <dl className={styles.fields}>
        <Field term="Reading">
          <span lang="ja">{item.reading}</span>
        </Field>
        <Field term="Meaning">
          {item.meanings.map((m) => meaningWithTransitivity(m, item.transitivity)).join('; ')}
        </Field>
        {item.hints.length > 0 && <Field term="Hint">{item.hints.join('; ')}</Field>}
        <Field term="Lesson">{item.lesson}</Field>
        {item.example && (
          <Field term="Example">
            <span className={styles.example}>
              <RubyText segments={item.example.jp} />
            </span>
            <span className={styles.english}>{item.example.en}</span>
          </Field>
        )}
      </dl>
    </>
  );
}

export function LearnCard({
  item,
  isKanjiLearned,
}: {
  readonly item: Item;
  readonly isKanjiLearned: (kanji: string) => boolean;
}): React.JSX.Element {
  return (
    <article className={styles.card} aria-label="Learn card">
      {item.category === 'kana' && <KanaCard item={item} />}
      {item.category === 'kanji' && <KanjiCard item={item} />}
      {isWord(item) && <WordCard item={item} isKanjiLearned={isKanjiLearned} />}
      {isGrammar(item) && <GrammarLearnCard item={item} />}
    </article>
  );
}
