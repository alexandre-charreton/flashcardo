/**
 * Text cleaning for deck fields (ADR-006 "Content rules applied at build time"). Pure functions.
 */
import { katakanaToHiragana, stripHtml } from '../text';

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function fromCodePoint(code: number, original: string): string {
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original;
}

/** Decodes numeric entities (&#NNN; &#xHH;) only. */
function decodeNumericEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (m, dec: string) => fromCodePoint(Number.parseInt(dec, 10), m))
    .replace(/&#x([0-9a-f]+);/gi, (m, hex: string) => fromCodePoint(Number.parseInt(hex, 16), m));
}

/** Decodes the named entities that occur in the deck plus numeric entities. Unknown entities are kept as they are. */
export function decodeEntities(text: string): string {
  return decodeNumericEntities(text).replace(/&([a-z]+);/gi, (m, name: string) => NAMED_ENTITIES[name] ?? m);
}

/** stripHtml (tools/lib/text.ts) + numeric entities (&#NNN; &#xHH;) + NFC + whitespace collapsed + trimmed. */
export function cleanText(html: string): string {
  return decodeNumericEntities(stripHtml(html)).normalize('NFC').replace(/\s+/g, ' ').trim();
}

/** Splits a usage hint off: everything from the first '＋' or '+' to the end. hint is '+ <rest trimmed>'. */
export function splitHint(text: string): { readonly text: string; readonly hint?: string } {
  const at = text.search(/[＋+]/);
  if (at < 0) return { text };
  const rest = text.slice(at + 1).trim();
  return { text: text.slice(0, at).trim(), hint: rest ? `+ ${rest}` : '+' };
}

/** Splits an English gloss (already cleaned) on ';' into trimmed non-empty senses. */
export function splitMeanings(gloss: string): string[] {
  return gloss
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Dedup key (ADR-006): NFKC, all whitespace removed, katakana folded to hiragana; `${written}|${reading}`. */
export function wordKey(written: string, reading: string): string {
  const norm = (s: string): string => katakanaToHiragana(s.normalize('NFKC').replace(/\s+/g, ''));
  return `${norm(written)}|${norm(reading)}`;
}

/** True if the text contains '～', '〜' or '＿' (slot/affix decoration). */
export function hasSlotDecoration(text: string): boolean {
  return /[～〜＿]/.test(text);
}
