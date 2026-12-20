/**
 * Synthetic Kanjis and Lessons items for engine tests (R24: invented glosses; common words with made-up meanings).
 * Kana tests use the built-in KANA_ITEMS table.
 */
import type { GrammarItem, KanjiItem, LessonItem, WrittenSegment } from '../../src/domain/items';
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

/** A synthetic grammar exercise (ADR-020): one cue whose options are words, so a careless engine could mix them up. */
export function grammarItem(slug: string, overrides: Partial<GrammarItem> = {}): GrammarItem {
  return {
    id: `lesson:gr:5-${slug}`,
    category: 'lesson',
    subtype: 'grammar',
    lesson: 5,
    order: 100,
    title: `Synthetic point ${slug}`,
    ref: 'Genki I: p.1',
    instruction: ['Choose the right word.'],
    cues: [{ prompt: ['これは＿＿です。'], options: [['ねこ'], ['いぬ']], correct: [0] }],
    images: {},
    ...overrides,
  };
}
