/**
 * Item types of the three stored/built-in categories (docs/architecture.md §10.1, ADR-006, ADR-010, ADR-020).
 * Pure types and constants only.
 */
import type { RichNode } from './richText';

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
  /** Valid readings that Genki does not teach, in hiragana. Never shown: a wrong option must not be one of them (R27).
   *  Absent in packs before schema version 4. */
  readonly alsoRead?: readonly string[] | undefined;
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

/** A word or an expression of the Lessons category (grammar items are `GrammarItem`). */
export interface LessonItem {
  /** 'lesson:deck:<noteId>' | 'lesson:ue:<h>' | 'lesson:rw:<h>'. */
  readonly id: string;
  readonly category: 'lesson';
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

/** One cue of a grammar page (R30): its prompt and its hand-written options; `correct` lists the right ones (1 or more). */
export interface GrammarCue {
  readonly prompt: readonly RichNode[];
  /** As authored, in source order: 2 to 6 (decisions.md 2026-12-20). */
  readonly options: readonly (readonly RichNode[])[];
  readonly correct: readonly number[];
}

/** A GSR grammar page with a multiple-choice variant (R30, R52.4; ADR-020 §2). */
export interface GrammarItem {
  /** 'lesson:gr:<lesson>-<slug>', e.g. 'lesson:gr:4-grammar-1'. */
  readonly id: string;
  readonly category: 'lesson';
  readonly subtype: 'grammar';
  /** 1..23. */
  readonly lesson: number;
  /** In the Lessons order: after the words of its lesson, in page order (R30). */
  readonly order: number;
  /** R52.4.1: the linked grammar-index section's heading, or the page title without its prefix. */
  readonly title: string;
  /** The first linked grammar-index section (R52.4.2), if any. */
  readonly pointId?: string;
  /** The book page and problem, as the page gives them. */
  readonly ref: string;
  /** R30.2: may be empty. */
  readonly instruction: readonly RichNode[];
  /** At least one. */
  readonly cues: readonly GrammarCue[];
  /** Picture file → data URL, for `img` nodes of the instruction and the cues. */
  readonly images: Readonly<Record<string, string>>;
}

/** A grammar-index section (R52.4.2; ADR-020 §3), stored once and shared by the items that link it. */
export interface GrammarPoint {
  /** 'l<lesson>-p<n>', e.g. 'l4-p1'. */
  readonly id: string;
  readonly lesson: number;
  readonly title: string;
  /** E.g. 'Genki I: p.41-42'. */
  readonly ref: string;
  readonly body: readonly RichNode[];
}

export type Item = KanaItem | KanjiItem | LessonItem | GrammarItem;

export const isGrammar = (item: Item): item is GrammarItem => item.category === 'lesson' && item.subtype === 'grammar';

/** A word or an expression of the Lessons category. */
export const isWord = (item: Item): item is LessonItem => item.category === 'lesson' && item.subtype !== 'grammar';
