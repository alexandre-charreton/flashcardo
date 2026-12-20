/** Hand-made questions for component tests (no engine randomness). */
import type { WrittenSegment } from '../../src/domain/items';
import type { Face, Question } from '../../src/domain/questions';
import type { QuestionFormat } from '../../src/domain/formats';

export const kana = (text: string): Face => ({ kind: 'kana', text });
export const romaji = (text: string): Face => ({ kind: 'romaji', text });
export const kanji = (text: string): Face => ({ kind: 'kanji', text });
export const reading = (text: string): Face => ({ kind: 'reading', text });
export const meaning = (text: string): Face => ({ kind: 'meaning', text });
export const word = (segments: readonly WrittenSegment[], furigana = true): Face => ({
  kind: 'word',
  segments,
  furigana,
});

/** The first option is correct unless `correctIndex` says otherwise. */
export function question(
  format: QuestionFormat,
  prompt: Face,
  options: readonly Face[],
  extra: { correctIndex?: number; hints?: readonly string[]; itemId?: string } = {},
): Question {
  const itemId = extra.itemId ?? 'item:0';
  const correctIndex = extra.correctIndex ?? 0;
  return {
    itemId,
    format,
    prompt,
    hints: extra.hints ?? [],
    options: options.map((face, i) => ({ itemId: i === correctIndex ? itemId : `item:other-${i}`, face })),
    correctIndex,
  };
}

/** 山川 with per-kanji readings (やま, かわ). */
export const YAMAKAWA: readonly WrittenSegment[] = [
  { text: '山', reading: 'やま', kanji: ['山'] },
  { text: '川', reading: 'かわ', kanji: ['川'] },
];

export const KANA_QUESTION = question('kana-to-romaji', kana('か'), [
  romaji('ka'),
  romaji('sa'),
  romaji('ta'),
  romaji('na'),
]);
