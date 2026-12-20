/** Renders one face of a question (ADR-012 §2, ADR-015 §3): Japanese in Japanese type, words with R36 furigana. */
import type * as React from 'react';
import type { Face } from '../../domain/questions';
import { WrittenForm } from '../WrittenForm';
import styles from './Study.module.css';

export function FaceView({
  face,
  isKanjiLearned,
  role,
}: {
  readonly face: Face;
  readonly isKanjiLearned: (kanji: string) => boolean;
  readonly role: 'prompt' | 'option';
}): React.JSX.Element {
  const big = role === 'prompt';
  switch (face.kind) {
    case 'kana':
    case 'kanji':
      return (
        <span lang="ja" className={big ? styles.glyph : styles.ja}>
          {face.text}
        </span>
      );
    case 'reading':
      return (
        <span lang="ja" className={big ? styles.jaPrompt : styles.ja}>
          {face.text}
        </span>
      );
    case 'word':
      return (
        <span className={big ? styles.jaPrompt : styles.ja}>
          <WrittenForm segments={face.segments} isLearned={isKanjiLearned} showFurigana={face.furigana} />
        </span>
      );
    case 'romaji':
    case 'meaning':
      return <span className={big ? styles.textPrompt : undefined}>{face.text}</span>;
  }
}
