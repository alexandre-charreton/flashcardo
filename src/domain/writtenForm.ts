/**
 * Written-form furigana segmentation (ADR-010, R36, R37). Pure and deterministic.
 *
 * A written form is split into kana runs (no furigana) and kanji segments with a reading: one per kanji when the
 * reading can be partitioned with the kanji's candidate readings, one per kanji run otherwise, and one for the whole
 * word when the kana around the kanji do not match the reading.
 */
import type { WrittenSegment } from './items';

/** kanji → hiragana readings. */
export type ReadingCandidates = ReadonlyMap<string, readonly string[]>;
export type SegmentationKind = 'none' | 'per-kanji' | 'per-run' | 'whole-word';
export interface Segmentation {
  readonly segments: WrittenSegment[];
  readonly kind: SegmentationKind;
}

const ITERATION_MARK = '々';

/** U+30A1–U+30F6 → U+3041–U+3096; everything else unchanged. */
export function foldKatakana(text: string): string {
  return text.replace(/[\u30a1-\u30f6]/gu, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

/** CJK Ext-A U+3400–4DBF, Unified U+4E00–9FFF, Compatibility U+F900–FAFF, and 々 (U+3005). */
export function isKanjiChar(ch: string): boolean {
  return /^[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u3005]$/u.test(ch);
}

/** R37.1: distinct kanji in order of first appearance; 々 counts as the kanji before it (a leading 々 is ignored);
 *  kana, ～, punctuation and Latin are ignored. */
export function kanjiOfWritten(written: string): string[] {
  const out: string[] = [];
  for (const ch of Array.from(written)) {
    if (ch !== ITERATION_MARK && isKanjiChar(ch) && !out.includes(ch)) out.push(ch);
  }
  return out;
}

/** Rendaku: the voiced forms of a first kana. */
// prettier-ignore
const VOICED: Readonly<Record<string, readonly string[]>> = {
  か: ['が'], き: ['ぎ'], く: ['ぐ'], け: ['げ'], こ: ['ご'],
  さ: ['ざ'], し: ['じ'], す: ['ず'], せ: ['ぜ'], そ: ['ぞ'],
  た: ['だ'], ち: ['ぢ', 'じ'], つ: ['づ', 'ず'], て: ['で'], と: ['ど'],
  は: ['ば', 'ぱ'], ひ: ['び', 'ぴ'], ふ: ['ぶ', 'ぷ'], へ: ['べ', 'ぺ'], ほ: ['ぼ', 'ぽ'],
};
const GEMINATING = new Set(['つ', 'く', 'ち', 'き']);

/** Gemination: the last kana つ/く/ち/き → っ. Only for readings of 2 kana or more (a reading is never just 'っ'). */
function geminated(chars: readonly string[]): string | null {
  const last = chars.at(-1);
  return chars.length >= 2 && last !== undefined && GEMINATING.has(last)
    ? [...chars.slice(0, -1), 'っ'].join('')
    : null;
}

/** A reading plus its rendaku variant (first kana voiced: か→が … ほ→ぼ/ぽ, ち→ぢ/じ, つ→づ/ず) and its gemination
 *  variant (last kana つ/く/ち/き → っ), and both combined; distinct, in that order. */
export function readingVariants(reading: string): string[] {
  const chars = Array.from(reading);
  const [first, ...rest] = chars;
  if (first === undefined) return [];
  const voiced = (VOICED[first] ?? []).map((v) => [v, ...rest]);
  const all = [chars, ...voiced];
  const out = [...all.map((c) => c.join('')), ...all.map(geminated).filter((g): g is string => g !== null)];
  return [...new Set(out)];
}

interface Run {
  readonly text: string;
  readonly isKanji: boolean;
}

function runsOf(written: string): Run[] {
  const runs: Run[] = [];
  for (const ch of Array.from(written)) {
    const isKanji = isKanjiChar(ch);
    const last = runs.at(-1);
    if (last && last.isKanji === isKanji) runs[runs.length - 1] = { text: last.text + ch, isKanji };
    else runs.push({ text: ch, isKanji });
  }
  return runs;
}

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface KanjiSlot {
  readonly text: string;
  /** The kanji whose readings apply (々 → the previous kanji). */
  readonly kanji: string;
  /** Candidate readings as variants, longest first, ties in candidate order. */
  readonly variants: readonly string[];
}

function slotsOf(chars: readonly string[], candidates: ReadingCandidates): KanjiSlot[] {
  let previous: string | undefined;
  return chars.map((text) => {
    const kanji = text === ITERATION_MARK && previous !== undefined ? previous : text;
    previous = kanji;
    const variants = (candidates.get(kanji) ?? [])
      .flatMap(readingVariants)
      .map((v, i) => ({ v, i }))
      .sort((a, b) => Array.from(b.v).length - Array.from(a.v).length || a.i - b.i)
      .map(({ v }) => v);
    return { text, kanji, variants: [...new Set(variants)] };
  });
}

/** Depth-first partition of a run's reading over its kanji: the first complete partition wins (reading fully used,
 *  every kanji ≥ 1 kana). Matching is on the folded reading; slices come from the original one (same offsets). */
function partition(reading: string, slots: readonly KanjiSlot[]): WrittenSegment[] | null {
  const folded = foldKatakana(reading);
  const walk = ([slot, ...rest]: readonly KanjiSlot[], offset: number): WrittenSegment[] | null => {
    if (!slot) return offset === folded.length ? [] : null;
    for (const v of slot.variants) {
      if (!folded.startsWith(v, offset)) continue;
      const tail = walk(rest, offset + v.length);
      if (tail)
        return [{ text: slot.text, reading: reading.slice(offset, offset + v.length), kanji: [slot.kanji] }, ...tail];
    }
    return null;
  };
  return walk(slots, 0);
}

function kanjiRunSegments(run: string, reading: string, candidates: ReadingCandidates): WrittenSegment[] {
  const chars = Array.from(run);
  const perKanji = chars.length >= 2 ? partition(reading, slotsOf(chars, candidates)) : null;
  return perKanji ?? [{ text: run, reading, kanji: kanjiOfWritten(run) }];
}

export function segmentWrittenForm(written: string, reading: string, candidates: ReadingCandidates): Segmentation {
  const runs = runsOf(written);
  if (!runs.some((r) => r.isKanji)) return { segments: [{ text: written, kanji: [] }], kind: 'none' };
  const pattern = runs.map((r) => (r.isKanji ? '(.+?)' : escapeRegExp(foldKatakana(r.text)))).join('');
  const match = new RegExp(`^${pattern}$`, 'u').exec(foldKatakana(reading));
  if (!match) {
    return { segments: [{ text: written, reading, kanji: kanjiOfWritten(written) }], kind: 'whole-word' };
  }
  // Folding keeps UTF-16 lengths, so offsets in the folded reading are offsets in the original one.
  const segments: WrittenSegment[] = [];
  let offset = 0;
  let group = 1;
  for (const run of runs) {
    if (!run.isKanji) {
      segments.push({ text: run.text, kanji: [] });
      offset += run.text.length;
      continue;
    }
    const length = (match[group++] ?? '').length;
    segments.push(...kanjiRunSegments(run.text, reading.slice(offset, offset + length), candidates));
    offset += length;
  }
  const perKanji = segments.every((s) => s.kanji.length === 0 || Array.from(s.text).length === 1);
  return { segments, kind: perKanji ? 'per-kanji' : 'per-run' };
}

/** R36: a segment shows furigana iff it has a reading and at least one of its kanji is not learned. */
export function furiganaVisible(segment: WrittenSegment, isLearned: (kanji: string) => boolean): boolean {
  return segment.reading !== undefined && segment.kanji.some((k) => !isLearned(k));
}
