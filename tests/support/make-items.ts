/**
 * Synthetic Kanjis and Lessons items for engine tests (R24: invented glosses; common words with made-up meanings).
 * Kana tests use the built-in KANA_ITEMS table.
 */
import type { KanjiItem, LessonItem, WrittenSegment } from '../../src/domain/items';
import { isKanjiChar } from '../../src/domain/writtenForm';

let order = 0;

export function kanjiItem(kanji: string, overrides: Partial<KanjiItem> = {}): KanjiItem {
  return {
    id: `kanji:${kanji}`,
    category: 'kanji',
    subtype: 'kanji',
    lesson: 3,
    order: order++,
    kanji,
    on: ['おん'],
    kun: ['くん'],
    meanings: [`meaning of ${kanji}`],
    ...overrides,
  };
}

/** Per-character segments: each kanji gets one hiragana character of the reading when lengths match, else whole word. */
function segmentsOf(written: string, reading: string): WrittenSegment[] {
  const chars = [...written];
  const kanji = chars.filter(isKanjiChar);
  if (kanji.length === 0) return [{ text: written, kanji: [] }];
  return [{ text: written, reading, kanji }];
}

export function wordItem(written: string, reading: string, overrides: Partial<LessonItem> = {}): LessonItem {
  const kanji = [...new Set([...written].filter(isKanjiChar))];
  return {
    id: `lesson:deck:${written}:${reading}:${overrides.lesson ?? 1}`,
    category: 'lesson',
    subtype: 'vocab',
    lesson: 1,
    order: order++,
    source: 'deck',
    written,
    reading,
    meanings: [`gloss ${written}`],
    hints: [],
    kanji,
    furigana: segmentsOf(written, reading),
    ...overrides,
  };
}
