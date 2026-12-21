/**
 * The grammar Learn card (R52.4, ADR-021 §6), in the order R52.4 sets: the point's name, GSR's explanation, the page's
 * instruction, 2 worked examples and the lesson. The book page under the name tells apart pages that share a point.
 */
import type * as React from 'react';
import { useEffect, useState } from 'react';
import type { GrammarItem, GrammarPoint } from '../../domain/items';
import { useRepository } from '../appContext';
import { RichText, richTextClass } from '../RichText';
import styles from './Learn.module.css';

/** The first `count` cues in source order, each with its first correct option (R52.4.4). */
const examplesOf = (item: GrammarItem, count = 2) =>
  item.cues.slice(0, count).map((cue) => ({ prompt: cue.prompt, answer: cue.options[cue.correct[0] ?? 0] ?? [] }));

/** `point`: the linked section; null when the page has none; undefined while it loads. */
export function GrammarCard({
  item,
  point,
}: {
  readonly item: GrammarItem;
  readonly point: GrammarPoint | null | undefined;
}): React.JSX.Element {
  return (
    <div className={styles.grammar}>
      <h2 className={styles.grammarName} lang="ja">
        {item.title}
      </h2>
      {item.ref !== '' && <p className={styles.grammarRef}>{item.ref}</p>}
      {item.pointId !== undefined && point === undefined && (
        <p className={styles.grammarNote}>Loading the explanation…</p>
      )}
      {point && (
        <section className={`${richTextClass} ${styles.explanation}`} aria-label="Explanation" tabIndex={0} lang="ja">
          <RichText nodes={point.body} images={{}} />
        </section>
      )}
      {item.instruction.length > 0 && (
        <div className={`${richTextClass} ${styles.grammarInstruction}`} data-testid="card-instruction" lang="ja">
          <RichText nodes={item.instruction} images={item.images} />
        </div>
      )}
      <ol className={styles.examples} aria-label="Examples">
        {examplesOf(item).map((example, n) => (
          <li key={n} className={`${richTextClass} ${styles.workedExample}`} lang="ja">
            <RichText nodes={example.prompt} images={item.images} />
            <span className={styles.arrow} aria-hidden="true">
              {' → '}
            </span>
            <span className={styles.exampleAnswer}>
              <RichText nodes={example.answer} images={item.images} />
            </span>
          </li>
        ))}
      </ol>
      <dl className={styles.fields}>
        <div className={styles.field}>
          <dt>Lesson</dt>
          <dd>{item.lesson}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Loads the linked grammar point from the pack (R52.4.2), then shows the card. */
export function GrammarLearnCard({ item }: { readonly item: GrammarItem }): React.JSX.Element {
  const repository = useRepository();
  const [loaded, setLoaded] = useState<{ readonly id: string; readonly point: GrammarPoint | null } | null>(null);
  const pointId = item.pointId;
  useEffect(() => {
    if (pointId === undefined) return;
    let active = true;
    repository.getGrammarPoint(pointId).then(
      (point) => {
        if (active) setLoaded({ id: pointId, point });
      },
      // An explanation that cannot be read is left out; the rest of the card stays.
      () => {
        if (active) setLoaded({ id: pointId, point: null });
      },
    );
    return () => {
      active = false;
    };
  }, [repository, pointId]);
  const point = pointId === undefined ? null : loaded?.id === pointId ? loaded.point : undefined;
  return <GrammarCard item={item} point={point} />;
}
