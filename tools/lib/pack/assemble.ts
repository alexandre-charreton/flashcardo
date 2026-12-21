/**
 * Pack assembly (docs/architecture.md §10.3, §10.4; ADR-006, ADR-010). Pure: same input → same output.
 *
 * Turns the deck words, the extra GSR words and the Kanjis items into one validated ContentPack, plus the build
 * report (counts and item ids only, never a gloss).
 */
import { createHash } from 'node:crypto';
import {
  ContentPackSchema,
  PACK_FORMAT,
  PACK_SCHEMA_VERSION,
  WrittenSegmentSchema,
  packIdInput,
  type ContentPack,
  type PackSources,
  type ReadingEntry,
} from '../../../src/content/schema';
import {
  LESSON_MAX,
  LESSON_MIN,
  type GrammarItem,
  type GrammarPoint,
  type KanjiItem,
  type LessonItem,
  type WrittenSegment,
} from '../../../src/domain/items';
import { kanjiOfWritten, segmentWrittenForm, type ReadingCandidates } from '../../../src/domain/writtenForm';
import type { DeckWord } from './deck';
import { PackBuildError } from './errors';
import type { ExtraWord } from './extra';
import type { Kanjidic } from './kanjidic';

export interface AssembleInput {
  /** The readings (ADR-018), Genki order; absent for a pack without readings (schema version 1). */
  readonly readings?: readonly ReadingEntry[];
  /** The grammar items (ADR-020), GSR order per lesson, without `order`; absent below schema version 3. Needs readings. */
  readonly grammar?: readonly Omit<GrammarItem, 'order'>[];
  /** The grammar-index sections the grammar items link (ADR-020 §3); given with `grammar`. */
  readonly grammarPoints?: readonly GrammarPoint[];
  /** Already ordered (orderDeckWords). */
  readonly deckWords: readonly DeckWord[];
  /** Already ordered (extraWords). */
  readonly extraWords: readonly ExtraWord[];
  readonly kanji: readonly KanjiItem[];
  readonly kanjidic: Kanjidic;
  /** Key `${written}|${reading}`. */
  readonly furiganaOverrides: ReadonlyMap<string, readonly WrittenSegment[]>;
  readonly sources: PackSources;
  readonly builtAt: string;
  /** Counts gathered before assembly (kanji meaning sources, dedup…). */
  readonly counts: Readonly<Record<string, number>>;
}

export interface BuildReport {
  /** All keys of architecture §10.4. */
  readonly counts: Readonly<Record<string, number>>;
  readonly perLesson: readonly { lesson: number; deck: number; ue: number; rw: number; kanji: number }[];
  /** Item ids. */
  readonly wholeWordFurigana: readonly string[];
  readonly warnings: readonly string[];
}

/** The count keys of architecture §10.4, in report order. */
export const REPORT_COUNT_KEYS = [
  'kanji',
  'kanjiWithoutReadings',
  'kanjiMeaningsFromOverride',
  'kanjiMeaningsFromFork',
  'kanjiMeaningsFromKanjidic',
  'lessonItems',
  'deckWords',
  'deckVocab',
  'deckExpressions',
  'usefulExpressions',
  'readingWords',
  'extraSkippedAsDeckWord',
  'extraMergedDuplicates',
  'wordsWithKanji',
  'wordsWithOnlyGenkiKanji',
  'deckWordsWithKanji',
  'deckWordsWithOnlyGenkiKanji',
  'furiganaPerKanji',
  'furiganaPerRun',
  'furiganaWholeWord',
  'furiganaFromOverride',
  'deckWordsWithExample',
  'transitivityTr',
  'transitivityIntr',
  'wordsWithHints',
] as const;

/** Counts the build gathers before assembly; assembly computes all the others. */
const INPUT_COUNT_KEYS = [
  'kanjiMeaningsFromOverride',
  'kanjiMeaningsFromFork',
  'kanjiMeaningsFromKanjidic',
  'extraSkippedAsDeckWord',
  'extraMergedDuplicates',
] as const;

const FURIGANA_REF = 'overrides/furigana.json';

/** Genki readings (on + kun) of each Kanjis item, then KANJIDIC2 on + kun of every kanji, distinct, in that order. */
export function readingCandidates(kanji: readonly KanjiItem[], kanjidic: Kanjidic): ReadingCandidates {
  const out = new Map<string, string[]>();
  const add = (k: string, readings: readonly string[]): void => {
    const list = out.get(k) ?? [];
    for (const r of readings) if (!list.includes(r)) list.push(r);
    out.set(k, list);
  };
  for (const item of kanji) add(item.kanji, [...item.on, ...item.kun]);
  for (const entry of kanjidic.entries.values()) add(entry.literal, [...entry.on, ...entry.kun]);
  return out;
}

/** 'lesson:ue:' | 'lesson:rw:' + first 12 hex chars of SHA-1(`${written}|${reading}`). */
export function extraItemId(source: 'ue' | 'rw', written: string, reading: string): string {
  const hash = createHash('sha1').update(`${written}|${reading}`, 'utf8').digest('hex');
  return `lesson:${source}:${hash.slice(0, 12)}`;
}

/** Parses content-src/overrides/furigana.json: { "<written>|<reading>": WrittenSegment[] }; each value must spell the
 *  written form exactly. */
export function parseFuriganaOverrides(text: string): ReadonlyMap<string, readonly WrittenSegment[]> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new PackBuildError(`the furigana overrides are not valid JSON: ${(e as Error).message}`, FURIGANA_REF);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new PackBuildError(
      'the furigana overrides must be a JSON object { "<written>|<reading>": [segments] }',
      FURIGANA_REF,
    );
  }
  const out = new Map<string, readonly WrittenSegment[]>();
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    const [written, reading, ...rest] = key.split('|');
    if (!written || !reading || rest.length > 0) {
      throw new PackBuildError(`override key "${key}" must be "<written>|<reading>"`, FURIGANA_REF);
    }
    const parsed = WrittenSegmentSchema.array().safeParse(value);
    if (!parsed.success) throw new PackBuildError(`override for "${key}" is not a list of segments`, FURIGANA_REF);
    if (parsed.data.map((s) => s.text).join('') !== written) {
      throw new PackBuildError(`override segments for "${key}" must spell "${written}" exactly`, FURIGANA_REF);
    }
    out.set(key, parsed.data);
  }
  return out;
}

type Word = (DeckWord & { readonly source: 'deck' }) | ExtraWord;

/** Lesson by lesson: the deck words, then the Useful Expressions, then the reading-passage words, each in input order. */
function orderedWords(deckWords: readonly DeckWord[], extraWords: readonly ExtraWord[]): Word[] {
  const out: Word[] = [];
  for (let lesson = LESSON_MIN; lesson <= LESSON_MAX; lesson++) {
    out.push(...deckWords.filter((w) => w.lesson === lesson).map((w) => ({ ...w, source: 'deck' as const })));
    for (const source of ['ue', 'rw'] as const) {
      out.push(...extraWords.filter((w) => w.lesson === lesson && w.source === source));
    }
  }
  return out;
}

const idOf = (w: Word): string =>
  w.source === 'deck' ? `lesson:deck:${w.noteId}` : extraItemId(w.source, w.written, w.reading);

/** Pure: same input → same output. Validates with ContentPackSchema; throws PackBuildError listing the issues. */
/** The words, each lesson followed by its grammar items in the given order; `order` renumbered without gaps (ADR-020 §6). */
function withGrammar(
  words: readonly LessonItem[],
  grammar: readonly Omit<GrammarItem, 'order'>[],
): (LessonItem | GrammarItem)[] {
  const lessons = [...new Set([...words, ...grammar].map((item) => item.lesson))].sort((a, b) => a - b);
  const merged = lessons.flatMap((lesson) => [
    ...words.filter((w) => w.lesson === lesson),
    ...grammar.filter((g) => g.lesson === lesson),
  ]);
  return merged.map((item, order) => ({ ...item, order }));
}

export function assemblePack(input: AssembleInput): { readonly pack: ContentPack; readonly report: BuildReport } {
  for (const key of INPUT_COUNT_KEYS) {
    if (input.counts[key] === undefined) throw new PackBuildError(`missing count "${key}"`, 'build counts');
  }
  const candidates = readingCandidates(input.kanji, input.kanjidic);
  const genkiKanji = new Set(input.kanji.map((k) => k.kanji));
  const usedOverrides = new Set<string>();
  const wholeWordFurigana: string[] = [];
  const c = {
    perKanji: 0,
    perRun: 0,
    wholeWord: 0,
    override: 0,
    withKanji: 0,
    onlyGenki: 0,
    deckWithKanji: 0,
    deckOnlyGenki: 0,
  };

  const lessons = orderedWords(input.deckWords, input.extraWords).map((w, order): LessonItem => {
    const id = idOf(w);
    const kanji = kanjiOfWritten(w.written);
    const key = `${w.written}|${w.reading}`;
    const override = input.furiganaOverrides.get(key);
    let furigana: readonly WrittenSegment[];
    if (override) {
      usedOverrides.add(key);
      furigana = override;
      c.override++;
    } else {
      const segmentation = segmentWrittenForm(w.written, w.reading, candidates);
      furigana = segmentation.segments;
      if (segmentation.kind === 'per-kanji') c.perKanji++;
      if (segmentation.kind === 'per-run') c.perRun++;
      if (segmentation.kind === 'whole-word') {
        c.wholeWord++;
        wholeWordFurigana.push(id);
      }
    }
    if (kanji.length > 0) {
      const onlyGenki = kanji.every((k) => genkiKanji.has(k));
      c.withKanji++;
      if (onlyGenki) c.onlyGenki++;
      if (w.source === 'deck') {
        c.deckWithKanji++;
        if (onlyGenki) c.deckOnlyGenki++;
      }
    }
    return {
      id,
      category: 'lesson',
      subtype: w.subtype,
      lesson: w.lesson,
      order,
      source: w.source,
      written: w.written,
      reading: w.reading,
      meanings: [...w.meanings],
      hints: [...w.hints],
      ...(w.source === 'deck' && w.transitivity ? { transitivity: w.transitivity } : {}),
      ...(w.source === 'deck' && w.pos ? { pos: w.pos } : {}),
      kanji,
      furigana: [...furigana],
      ...(w.source === 'deck' && w.example ? { example: w.example } : {}),
    };
  });

  const deckItems = lessons.filter((l) => l.source === 'deck');
  const computed: Record<string, number> = {
    kanji: input.kanji.length,
    kanjiWithoutReadings: input.kanji.filter((k) => k.on.length === 0 && k.kun.length === 0).length,
    lessonItems: lessons.length,
    deckWords: deckItems.length,
    deckVocab: deckItems.filter((l) => l.subtype === 'vocab').length,
    deckExpressions: deckItems.filter((l) => l.subtype === 'expression').length,
    usefulExpressions: lessons.filter((l) => l.source === 'ue').length,
    readingWords: lessons.filter((l) => l.source === 'rw').length,
    wordsWithKanji: c.withKanji,
    wordsWithOnlyGenkiKanji: c.onlyGenki,
    deckWordsWithKanji: c.deckWithKanji,
    deckWordsWithOnlyGenkiKanji: c.deckOnlyGenki,
    furiganaPerKanji: c.perKanji,
    furiganaPerRun: c.perRun,
    furiganaWholeWord: c.wholeWord,
    furiganaFromOverride: c.override,
    deckWordsWithExample: deckItems.filter((l) => l.example).length,
    transitivityTr: lessons.filter((l) => l.transitivity === 'tr').length,
    transitivityIntr: lessons.filter((l) => l.transitivity === 'intr').length,
    wordsWithHints: lessons.filter((l) => l.hints.length > 0).length,
  };
  const merged: Record<string, number> = { ...input.counts, ...computed };
  const counts: Record<string, number> = {};
  for (const key of REPORT_COUNT_KEYS) counts[key] = merged[key] ?? 0;
  for (const key of Object.keys(merged).sort()) counts[key] ??= merged[key] ?? 0;

  const perLesson: BuildReport['perLesson'][number][] = [];
  for (let lesson = LESSON_MIN; lesson <= LESSON_MAX; lesson++) {
    const inLesson = lessons.filter((l) => l.lesson === lesson);
    const row = {
      lesson,
      deck: inLesson.filter((l) => l.source === 'deck').length,
      ue: inLesson.filter((l) => l.source === 'ue').length,
      rw: inLesson.filter((l) => l.source === 'rw').length,
      kanji: input.kanji.filter((k) => k.lesson === lesson).length,
    };
    if (row.deck + row.ue + row.rw + row.kanji > 0) perLesson.push(row);
  }

  const unusedOverrides = input.furiganaOverrides.size - usedOverrides.size;
  const warnings = unusedOverrides > 0 ? [`${unusedOverrides} furigana override(s) match no Lessons word`] : [];

  const kanji = [...input.kanji];
  // A pack without readings stays version 1 (ADR-018 §1); the reading extractor (T-6-02) gives them.
  const readings = input.readings === undefined ? undefined : [...input.readings];
  if (readings !== undefined) counts.readings = readings.length;
  // The current version (ADR-020 §4) only with grammar; the schema refuses grammar without readings.
  const grammarPoints = input.grammar === undefined ? undefined : [...(input.grammarPoints ?? [])];
  const allLessons = withGrammar(lessons, input.grammar ?? []);
  const schemaVersion = grammarPoints !== undefined ? PACK_SCHEMA_VERSION : readings !== undefined ? 2 : 1;
  const candidate = {
    format: PACK_FORMAT,
    schemaVersion,
    // Hashed below from the parsed pack: the parse sets each item's keys in schema order (ADR-020 §6, stable ids).
    packId: '0'.repeat(64),
    builtAt: input.builtAt,
    sources: input.sources,
    counts,
    kanji,
    lessons: allLessons,
    ...(readings === undefined ? {} : { readings }),
    ...(grammarPoints === undefined ? {} : { grammarPoints }),
  };
  const parsed = ContentPackSchema.safeParse(candidate);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 10).map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new PackBuildError(`the assembled pack is invalid: ${issues.join('; ')}`, 'content pack');
  }
  const packId = createHash('sha256').update(packIdInput(parsed.data)).digest('hex');
  return { pack: { ...parsed.data, packId }, report: { counts, perLesson, wholeWordFurigana, warnings } };
}
