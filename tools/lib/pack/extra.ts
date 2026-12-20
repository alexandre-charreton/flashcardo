/**
 * Extra Lessons words from the GSR dictionary, jisho.js (R29, R31, R34; ADR-006 "R29 dedup", docs/architecture.md §10.3).
 *
 * Only two kinds of labels qualify: Useful Expressions `会L<n>(e)` (→ expressions) and reading-passage words
 * `読L<n>-I|II|III` (→ vocab). Every other label (main lists, kanji tables, Workbook, culture, grammar index, …) is
 * ignored. Words already in the deck are dropped; repeats merge into their earliest lesson.
 */
import { LESSON_MAX, LESSON_MIN } from '../../../src/domain/items';
import type { JishoEntry } from '../gsr';
import { cleanText, splitHint, splitMeanings, wordKey } from './clean';
import { PackBuildError } from './errors';

export interface JishoLabels {
  readonly ue: readonly number[];
  readonly rw: readonly number[];
}

const UE_LABEL = /^会L(\d+)\(e\)$/;
const RW_LABEL = /^読L(\d+)-(?:I|II|III)$/;

/** Splits `l` on ',' or ';' (trimmed) and keeps only qualifying labels: /^会L(\d+)\(e\)$/ → ue, /^読L(\d+)-(I|II|III)$/ → rw. */
export function parseJishoLabels(label: string): JishoLabels {
  const ue: number[] = [];
  const rw: number[] = [];
  for (const part of label.split(/[,;]/).map((s) => s.trim())) {
    const u = UE_LABEL.exec(part);
    if (u) ue.push(Number(u[1]));
    const r = RW_LABEL.exec(part);
    if (r) rw.push(Number(r[1]));
  }
  return { ue, rw };
}

export interface ExtraWord {
  readonly source: 'ue' | 'rw';
  readonly lesson: number;
  readonly subtype: 'vocab' | 'expression';
  readonly written: string;
  readonly reading: string;
  readonly meanings: readonly string[];
  readonly hints: readonly string[];
  /** Index of the first jisho entry of this word (source order). */
  readonly sourceIndex: number;
}

export interface ExtraWordsResult {
  /** Sorted by (lesson, source ue→rw, sourceIndex). */
  readonly words: ExtraWord[];
  readonly skippedAsDeckWord: number;
  readonly mergedDuplicates: number;
  /** Entries with no qualifying label. */
  readonly ignoredEntries: number;
}

interface Merged {
  readonly first: Omit<ExtraWord, 'source' | 'lesson' | 'subtype'>;
  readonly ue: number[];
  readonly rw: number[];
}

function distinct(values: readonly (string | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => v !== undefined && v.length > 0))];
}

/** `ja` is 'written|reading' or 'kana'; `en` holds ';'-separated senses with optional '+ hint' parts. */
function parseEntry(entry: JishoEntry, index: number): Merged['first'] {
  const ref = `jisho entry ${index}`;
  const [writtenRaw = '', readingRaw] = entry.ja.split('|');
  const written = splitHint(cleanText(writtenRaw));
  const reading = readingRaw === undefined ? written : splitHint(cleanText(readingRaw));
  if (!reading.text) throw new PackBuildError('empty reading', ref);
  const senses = splitMeanings(cleanText(entry.en)).map(splitHint);
  const meanings = senses.map((s) => s.text).filter((s) => s.length > 0);
  if (meanings.length === 0) throw new PackBuildError('no English meaning', ref);
  return {
    written: written.text || reading.text,
    reading: reading.text,
    meanings,
    hints: distinct([reading.hint, written.hint, ...senses.map((s) => s.hint)]),
    sourceIndex: index,
  };
}

/** deckKeys = wordKey(written, reading) of every deck word (any lesson). */
export function extraWords(entries: readonly JishoEntry[], deckKeys: ReadonlySet<string>): ExtraWordsResult {
  const merged = new Map<string, Merged>();
  let skippedAsDeckWord = 0;
  let mergedDuplicates = 0;
  let ignoredEntries = 0;
  entries.forEach((entry, index) => {
    const labels = parseJishoLabels(entry.l);
    if (labels.ue.length === 0 && labels.rw.length === 0) {
      ignoredEntries++;
      return;
    }
    const outside = [...labels.ue, ...labels.rw].find((n) => n < LESSON_MIN || n > LESSON_MAX);
    if (outside !== undefined) {
      throw new PackBuildError(`lesson ${outside} is outside ${LESSON_MIN}–${LESSON_MAX}`, `jisho entry ${index}`);
    }
    const word = parseEntry(entry, index);
    const key = wordKey(word.written, word.reading);
    if (deckKeys.has(key)) {
      skippedAsDeckWord++;
      return;
    }
    const known = merged.get(key);
    if (known) {
      known.ue.push(...labels.ue);
      known.rw.push(...labels.rw);
      mergedDuplicates++;
    } else {
      merged.set(key, { first: word, ue: [...labels.ue], rw: [...labels.rw] });
    }
  });
  const words = [...merged.values()].map(({ first, ue, rw }): ExtraWord => {
    const lesson = Math.min(...ue, ...rw);
    return {
      source: ue.includes(lesson) ? 'ue' : 'rw',
      lesson,
      subtype: ue.length > 0 ? 'expression' : 'vocab',
      ...first,
    };
  });
  const rank = (w: ExtraWord): number => (w.source === 'ue' ? 0 : 1);
  words.sort((a, b) => a.lesson - b.lesson || rank(a) - rank(b) || a.sourceIndex - b.sourceIndex);
  return { words, skippedAsDeckWord, mergedDuplicates, ignoredEntries };
}
