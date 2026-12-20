/** A written form with furigana above the kanji that are not learned yet (R36, ADR-010). React elements only. */
import type * as React from 'react';
import type { WrittenSegment } from '../domain/items';
import { furiganaVisible } from '../domain/writtenForm';

export function WrittenForm({
  segments,
  isLearned,
  showFurigana = true,
}: {
  readonly segments: readonly WrittenSegment[];
  readonly isLearned: (kanji: string) => boolean;
  /** false hides every reading (R36/R37 prompts). */
  readonly showFurigana?: boolean;
}): React.JSX.Element {
  return (
    <span lang="ja">
      {segments.map((segment, i) =>
        showFurigana && furiganaVisible(segment, isLearned) ? (
          <ruby key={i}>
            {segment.text}
            <rt>{segment.reading}</rt>
          </ruby>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
