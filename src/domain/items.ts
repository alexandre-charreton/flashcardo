/**
 * Item types of the three stored/built-in categories (docs/architecture.md §10.1, ADR-006, ADR-010).
 * Pure types and constants only.
 */

export type Category = 'kana' | 'kanji' | 'lesson' | 'reading';
/** What the content pack carries in schema v1. */
export type StoredCategory = 'kanji' | 'lesson';

/** Lowest and highest Genki lesson of a Lessons item (R28). */
export const LESSON_MIN = 0;
export const LESSON_MAX = 23;
/** First lesson of Genki's kanji curriculum (R26). */
export const KANJI_LESSON_MIN = 3;

export interface KanaItem {
  /** 'kana:<kana>', e.g. 'kana:きゃ'. */
  readonly id: string;
  readonly category: 'kana';
  readonly subtype: 'hiragana' | 'katakana';
  readonly group: 'basic' | 'voiced' | 'combined' | 'extended';
  /** R25: kana have no lesson. */
  readonly lesson: null;
  /** 0..227, R25 order. */
  readonly order: number;
  readonly kana: string;
  /** Hepburn as in Genki. */
  readonly romaji: string;
}

export interface KanjiItem {
  /** 'kanji:<char>'. */
  readonly id: string;
  readonly category: 'kanji';
  readonly subtype: 'kanji';
  /** 3..23. */
  readonly lesson: number;
  /** 0..316, Genki order. */
  readonly order: number;
  /** One character. */
  readonly kanji: string;
  /** Hiragana (R27). */
  readonly on: readonly string[];
  /** Hiragana stems (R27). */
  readonly kun: readonly string[];
  /** 1..3, as the GSR fork gives them, English or French; KANJIDIC2 (English) as fallback (R26, ADR-007). */
  readonly meanings: readonly string[];
}

/** A piece of a written form (ADR-010). */
export interface WrittenSegment {
  readonly text: string;
  /** Set iff `kanji.length > 0`. */
  readonly reading?: string;
  /** Kanji this reading covers (々 resolved). */
  readonly kanji: readonly string[];
}

/** A piece of an example sentence (R49). */
export interface RubySegment {
  readonly text: string;
  readonly ruby?: string;
  /** The highlighted target word. */
  readonly mark?: true;
}

export interface LessonItem {
  /** 'lesson:deck:<noteId>' | 'lesson:ue:<h>' | 'lesson:rw:<h>'. */
  readonly id: string;
  readonly category: 'lesson';
  /** 'grammar' arrives with schema v3 (Phase 7). */
  readonly subtype: 'vocab' | 'expression';
  /** 0..23. */
  readonly lesson: number;
  /** Unique in the category, R28/R29 order. */
  readonly order: number;
  readonly source: 'deck' | 'ue' | 'rw';
  /** Kanji spelling if any, else kana (R36); decorations kept (R34). */
  readonly written: string;
  /** Kana reading, decorations kept, hints removed. */
  readonly reading: string;
  /** ≥ 1, English (R28). */
  readonly meanings: readonly string[];
  /** R34, e.g. '+ negative'. */
  readonly hints: readonly string[];
  /** R35. */
  readonly transitivity?: 'tr' | 'intr';
  /** Normalised deck Part, e.g. 'u-verb'. */
  readonly pos?: string;
  /** R37.1: distinct kanji of `written`, 々 resolved. */
  readonly kanji: readonly string[];
  /** Concatenated texts === written. */
  readonly furigana: readonly WrittenSegment[];
  /** Deck words only (R49). */
  readonly example?: { readonly jp: readonly RubySegment[]; readonly en: string };
}

export type Item = KanaItem | KanjiItem | LessonItem;
