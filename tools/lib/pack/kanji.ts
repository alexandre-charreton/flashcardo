/**
 * Kanji curriculum and meanings → Kanjis items (R26, R27, ADR-007, docs/architecture.md §10.3).
 *
 * - Curriculum, Genki order and Genki readings: the GSR fork's kanji readings pages (`format: 'kanji'`,
 *   `readings: true`), lessons 3–23.
 * - Meanings, by precedence: private override file → the fork's kanji meanings page of the lesson (as is, English or
 *   French, D5 relaxed) → KANJIDIC2 English meanings → build error. No built-in fallback.
 *
 * Error messages name the kanji or the lesson, never a meaning text.
 */
import { HIRAGANA_READING } from '../../../src/content/schema';
import { KANJI_LESSON_MIN, LESSON_MAX, type KanjiItem } from '../../../src/domain/items';
import type { GsrPage } from '../gsr';
import { RE_HIRAGANA } from '../text';
import { PackBuildError } from './errors';
import type { Kanjidic } from './kanjidic';

/** The size of Genki's kanji curriculum, L3–L23 (R26). Checked by the build (T-2-08). */
export const EXPECTED_KANJI_COUNT = 317;
/** At most this many meanings per kanji (R26). */
const MAX_MEANINGS = 3;

export interface GenkiKanji {
  readonly kanji: string;
  readonly lesson: number;
  readonly order: number;
  readonly on: readonly string[];
  readonly kun: readonly string[];
  /** 0..3, from the lesson's meanings page, as is; [] = blank value. */
  readonly forkMeanings: readonly string[];
}

type Quizlet = Readonly<Record<string, unknown>>;

function isKanjiLessonPage(page: GsrPage): boolean {
  return page.lesson >= KANJI_LESSON_MIN && page.lesson <= LESSON_MAX && page.quiz?.format === 'kanji';
}

function isReadingsPage(page: GsrPage): boolean {
  return isKanjiLessonPage(page) && page.quiz?.readings === true;
}

function isMeaningsPage(page: GsrPage): boolean {
  return isKanjiLessonPage(page) && page.quiz?.meanings === true;
}

function asQuizlet(value: unknown): Quizlet | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Quizlet;
}

function sameKeySet(a: Quizlet, b: Quizlet): boolean {
  const ka = Object.keys(a);
  const kb = new Set(Object.keys(b));
  return ka.length === kb.size && ka.every((k) => kb.has(k));
}

function splitReadingList(kanji: string, part: string): string[] {
  const readings = part
    .split(/[、,]/)
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
  for (const r of readings) {
    if (!HIRAGANA_READING.test(r)) {
      throw new PackBuildError('a Genki reading is not hiragana', `kanji ${kanji}`);
    }
  }
  return readings;
}

/** `"on1、on2|kun1、kun2"` → on/kun lists (ADR-007). A value with no hiragana at all has no readings (e.g. 々). */
function parseReadings(kanji: string, value: string): { on: string[]; kun: string[] } {
  if (!RE_HIRAGANA.test(value)) return { on: [], kun: [] };
  const parts = value.split('|');
  if (parts.length > 2) {
    throw new PackBuildError(`a readings value has ${parts.length} '|'-separated parts (at most 2)`, `kanji ${kanji}`);
  }
  return { on: splitReadingList(kanji, parts[0] ?? ''), kun: splitReadingList(kanji, parts[1] ?? '') };
}

/** Splits a fork meaning value on ';', trims, drops empty parts, keeps the first 3. Throws PackBuildError
 *  (ref `kanji <k>`) when the value contains kana (U+3040–U+30FF) or an HTML tag (/<[a-z\/!]/i). */
export function splitForkMeaning(kanji: string, value: string): string[] {
  if (/[\u3040-\u30ff]/u.test(value)) {
    throw new PackBuildError('a fork meaning contains kana (wrong page?)', `kanji ${kanji}`);
  }
  if (/<[a-z/!]/i.test(value)) {
    throw new PackBuildError('a fork meaning contains an HTML tag (wrong page?)', `kanji ${kanji}`);
  }
  return value
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, MAX_MEANINGS);
}

function quizletOf(page: GsrPage): Quizlet {
  const quizlet = asQuizlet(page.quiz?.quizlet);
  if (!quizlet) {
    throw new PackBuildError('the kanji readings page has no quizlet object', `lesson ${page.lesson} (${page.slug})`);
  }
  return quizlet;
}

function meaningsPageOf(pages: readonly GsrPage[], lesson: number, readings: Quizlet): Quizlet {
  const candidates = pages
    .filter((p) => p.lesson === lesson && isMeaningsPage(p))
    .map((p) => asQuizlet(p.quiz?.quizlet))
    .filter((q): q is Quizlet => q !== null && sameKeySet(q, readings));
  const [only] = candidates;
  if (candidates.length !== 1 || !only) {
    throw new PackBuildError(`expected one kanji meanings page, found ${candidates.length}`, `lesson ${lesson}`);
  }
  return only;
}

/** Readings pages = quiz.format === 'kanji' && quiz.readings === true, lessons 3–23, at most one per lesson.
 *  Meanings page of a lesson = the page with quiz.format === 'kanji' && quiz.meanings === true whose quizlet key set
 *  equals that lesson's readings-page key set; exactly one per lesson that has a readings page. */
export function kanjiCurriculum(pages: readonly GsrPage[]): GenkiKanji[] {
  const readingsPages = pages.filter(isReadingsPage).sort((a, b) => a.lesson - b.lesson);
  const out: GenkiKanji[] = [];
  const seen = new Set<string>();
  let previousLesson: number | null = null;
  for (const page of readingsPages) {
    if (page.lesson === previousLesson) {
      throw new PackBuildError('two kanji readings pages for one lesson', `lesson ${page.lesson}`);
    }
    previousLesson = page.lesson;
    const readings = quizletOf(page);
    const meanings = meaningsPageOf(pages, page.lesson, readings);
    for (const [kanji, value] of Object.entries(readings)) {
      if ([...kanji].length !== 1) {
        throw new PackBuildError('a readings key is not exactly one character', `kanji ${kanji}`);
      }
      if (seen.has(kanji)) throw new PackBuildError('duplicate kanji in the readings pages', `kanji ${kanji}`);
      seen.add(kanji);
      if (typeof value !== 'string') {
        throw new PackBuildError('a readings value is not a string', `kanji ${kanji}`);
      }
      const meaning = meanings[kanji];
      if (typeof meaning !== 'string') {
        throw new PackBuildError('a meanings value is not a string', `kanji ${kanji}`);
      }
      out.push({
        kanji,
        lesson: page.lesson,
        order: out.length,
        ...parseReadings(kanji, value),
        forkMeanings: splitForkMeaning(kanji, meaning),
      });
    }
  }
  return out;
}

/** Parses content-src/overrides/kanji-meanings.json: { "<kanji>": ["meaning", …] } with 1–3 non-empty strings each. */
export function parseKanjiMeaningOverrides(text: string): ReadonlyMap<string, readonly string[]> {
  const ref = 'overrides/kanji-meanings.json';
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new PackBuildError(`the kanji meaning overrides are not valid JSON: ${(e as Error).message}`, ref);
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new PackBuildError('the kanji meaning overrides must be a JSON object { "<kanji>": ["meaning", …] }', ref);
  }
  const out = new Map<string, readonly string[]>();
  for (const [kanji, value] of Object.entries(data as Record<string, unknown>)) {
    if ([...kanji].length !== 1) {
      throw new PackBuildError(`override key "${kanji}" must be exactly one kanji`, ref);
    }
    if (
      !Array.isArray(value) ||
      value.length < 1 ||
      value.length > MAX_MEANINGS ||
      !value.every((m): m is string => typeof m === 'string' && m.trim().length > 0)
    ) {
      throw new PackBuildError(`override for kanji ${kanji} must be a list of 1 to 3 non-empty strings`, ref);
    }
    out.set(
      kanji,
      value.map((m) => m.trim()),
    );
  }
  return out;
}

export interface KanjiItemsResult {
  readonly items: KanjiItem[];
  readonly counts: {
    readonly fromOverride: number;
    readonly fromFork: number;
    readonly fromKanjidic: number;
    readonly withoutReadings: number;
  };
}

/** The dictionary's readings of a kanji that Genki does not teach (R27): on'yomi, kun'yomi stems, whole kun'yomi. */
function otherReadings(g: GenkiKanji, kanjidic: Kanjidic): string[] {
  const entry = kanjidic.entries.get(g.kanji);
  if (entry === undefined) return [];
  const taught = new Set([...g.on, ...g.kun]);
  const all = new Set([...entry.on, ...entry.kun, ...entry.kunWhole]);
  return [...all].filter((r) => !taught.has(r) && HIRAGANA_READING.test(r));
}

export function kanjiItems(
  curriculum: readonly GenkiKanji[],
  kanjidic: Kanjidic,
  overrides: ReadonlyMap<string, readonly string[]>,
): KanjiItemsResult {
  let fromOverride = 0;
  let fromFork = 0;
  let fromKanjidic = 0;
  let withoutReadings = 0;
  const items = curriculum.map((g): KanjiItem => {
    let meanings: readonly string[];
    const override = overrides.get(g.kanji);
    const dictionary = kanjidic.entries.get(g.kanji)?.meanings ?? [];
    if (override) {
      meanings = override;
      fromOverride++;
    } else if (g.forkMeanings.length > 0) {
      meanings = g.forkMeanings;
      fromFork++;
    } else if (dictionary.length > 0) {
      meanings = dictionary.slice(0, MAX_MEANINGS);
      fromKanjidic++;
    } else {
      throw new PackBuildError(`no meaning for kanji ${g.kanji}`, `kanji ${g.kanji}`);
    }
    if (g.on.length === 0 && g.kun.length === 0) withoutReadings++;
    return {
      id: `kanji:${g.kanji}`,
      category: 'kanji',
      subtype: 'kanji',
      lesson: g.lesson,
      order: g.order,
      kanji: g.kanji,
      on: [...g.on],
      kun: [...g.kun],
      meanings: [...meanings],
      alsoRead: otherReadings(g, kanjidic),
    };
  });
  return { items, counts: { fromOverride, fromFork, fromKanjidic, withoutReadings } };
}
