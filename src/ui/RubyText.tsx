/** An example sentence: ruby where the deck gives it, the target word emphasised (R49). React elements only. */
import type * as React from 'react';
import type { RubySegment } from '../domain/items';

function Segment({ segment }: { readonly segment: RubySegment }): React.JSX.Element {
  const text =
    segment.ruby === undefined ? (
      <span>{segment.text}</span>
    ) : (
      <ruby>
        {segment.text}
        <rt>{segment.ruby}</rt>
      </ruby>
    );
  return segment.mark ? <strong>{text}</strong> : text;
}

export function RubyText({ segments }: { readonly segments: readonly RubySegment[] }): React.JSX.Element {
  return (
    <span lang="ja">
      {segments.map((segment, i) => (
        <Segment key={i} segment={segment} />
      ))}
    </span>
  );
}
