/**
 * What a prompt or an option shows ("faces") and the keys used by the no-ambiguity rule R33 (ADR-012 §2–3).
 * Shared by questions.ts and distractors.ts.
 */
import { meaningText, type WordFormat } from './formats';
import { isGrammar, isWord, type Item, type WrittenSegment } from './items';
import type { RichNode } from './richText';

export type Face =
  | { readonly kind: 'kana'; readonly text: string }
  | { readonly kind: 'romaji'; readonly text: string }
  | { readonly kind: 'kanji'; readonly text: string }
  | { readonly kind: 'reading'; readonly text: string }
  | { readonly kind: 'meaning'; readonly text: string }
  | { readonly kind: 'word'; readonly segments: readonly WrittenSegment[]; readonly furigana: boolean }
  /** A grammar cue or option (ADR-021 §1): authored rich text. */
  | { readonly kind: 'rich'; readonly nodes: readonly RichNode[] };

/** The sides of an item that word formats ask about; a rich face is never a side. */
export type Side = Exclude<Face['kind'], 'rich'>;

/** [prompt side, answer side] of each word format. */
export const SIDES: Readonly<Record<WordFormat, readonly [Side, Side]>> = {
  'kana-to-romaji': ['kana', 'romaji'],
  'romaji-to-kana': ['romaji', 'kana'],
  'kanji-to-meaning': ['kanji', 'meaning'],
  'meaning-to-kanji': ['meaning', 'kanji'],
  'kanji-to-reading': ['kanji', 'reading'],
  'word-to-meaning': ['word', 'meaning'],
  'meaning-to-word': ['meaning', 'word'],
  'written-to-reading': ['word', 'reading'],
};

/** NFKC, lower case, trimmed: how R33 compares texts. */
export const normalizeKey = (text: string): string => text.normalize('NFKC').toLowerCase().trim();

/** Every text that side of the item stands for: all senses of a meaning, all readings of a kanji (raw, not normalised). */
export function sideTexts(item: Item, side: Side): string[] {
  switch (side) {
    case 'kana':
      return item.category === 'kana' ? [item.kana] : [];
    case 'romaji':
      return item.category === 'kana' ? [item.romaji] : [];
    case 'kanji':
      return item.category === 'kanji' ? [item.kanji] : [];
    case 'word':
      return isWord(item) ? [item.written] : [];
    case 'reading':
      if (item.category === 'kanji') return [...item.on, ...item.kun];
      return isWord(item) ? [item.reading] : [];
    case 'meaning':
      // Word senses are keyed in sideKeys (with their R35 mark) and shown by sideFace (meaningText).
      return item.category === 'kanji' ? [...item.meanings] : [];
  }
}

/**
 * R33 keys. A word sense compares without its R35 mark, and two senses differ only when both are marked and the marks
 * differ: "to open (tr.)" and "to open (intr.)" are different meanings, but an unmarked "to open" meets both. So a
 * marked sense has one key (with its mark) and an unmarked sense has both marked keys.
 */
export function sideKeys(item: Item, side: Side): string[] {
  if (side === 'meaning' && isWord(item)) {
    const marks = item.transitivity === undefined ? (['tr', 'intr'] as const) : [item.transitivity];
    return item.meanings.flatMap((sense) => marks.map((mark) => `${normalizeKey(sense)} (${mark}.)`));
  }
  return sideTexts(item, side).map(normalizeKey);
}

/** The face of one side of the item. Kanji readings are chosen by the caller (one of several). */
export function sideFace(item: Item, side: Side, furigana = true): Face {
  if (side === 'word') return { kind: 'word', segments: isWord(item) ? item.furigana : [], furigana };
  if (side === 'meaning')
    return { kind: 'meaning', text: item.category === 'kana' || isGrammar(item) ? '' : meaningText(item) };
  return { kind: side, text: sideTexts(item, side)[0] ?? '' };
}

/** The text a face shows, normalised: two options with the same key are duplicates (R50). */
export function faceKey(face: Face): string {
  if (face.kind === 'rich') return JSON.stringify(face.nodes);
  return normalizeKey(face.kind === 'word' ? face.segments.map((s) => s.text).join('') : face.text);
}
