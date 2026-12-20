/** Question formats per item (R19–R21, R25, R27, R37) and the meaning text of prompts and options (R35). ADR-012. */
import { isGrammar, type Item, type KanjiItem, type LessonItem } from './items';

export type QuestionFormat =
  | 'kana-to-romaji'
  | 'romaji-to-kana'
  | 'kanji-to-meaning'
  | 'meaning-to-kanji'
  | 'kanji-to-reading'
  | 'word-to-meaning'
  | 'meaning-to-word'
  | 'written-to-reading'
  /** R30, ADR-021 §1: the page's instruction, one cue, and that cue's hand-written options. */
  | 'grammar-cue';

/** The formats whose options are other items' faces (ADR-012); every format but the grammar one. */
export type WordFormat = Exclude<QuestionFormat, 'grammar-cue'>;

/**
 * Formats valid for the item now. `isKanjiLearned(char)` is true only for a learned Kanjis item, so a kanji Genki never
 * teaches is never learned and its words never get `written-to-reading` (R37.2). Checked each time a question is built
 * (R37.3).
 */
export function formatsFor(item: Item, isKanjiLearned: (kanji: string) => boolean): QuestionFormat[] {
  switch (item.category) {
    case 'kana':
      return ['kana-to-romaji', 'romaji-to-kana'];
    case 'kanji':
      return item.on.length + item.kun.length > 0
        ? ['kanji-to-meaning', 'meaning-to-kanji', 'kanji-to-reading']
        : ['kanji-to-meaning', 'meaning-to-kanji'];
    case 'lesson':
      if (isGrammar(item)) return ['grammar-cue'];
      return item.kanji.length > 0 && item.kanji.every(isKanjiLearned)
        ? ['word-to-meaning', 'meaning-to-word', 'written-to-reading']
        : ['word-to-meaning', 'meaning-to-word'];
  }
}

/** Kanji: senses joined ", ". Words: each sense with " (tr.)" / " (intr.)" when flagged (R35), joined "; ". */
export function meaningText(item: KanjiItem | LessonItem): string {
  if (item.category === 'kanji') return item.meanings.join(', ');
  const suffix = item.transitivity === undefined ? '' : ` (${item.transitivity}.)`;
  return item.meanings.map((m) => `${m}${suffix}`).join('; ');
}
