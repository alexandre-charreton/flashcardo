/**
 * The content-pack build (docs/architecture.md §10.3): reads the user's private sources on the PC and assembles the
 * pack. Sources: the Genki vocabulary .apkg, the GSR fork (kanji pages, jisho.js), KANJIDIC2 and optional overrides.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { ContentPack } from '../../../src/content/schema';
import { readApkg } from '../apkg-reader';
import { listLessonPages, readJisho } from '../gsr';
import { assemblePack, parseFuriganaOverrides, type BuildReport } from './assemble';
import { wordKey } from './clean';
import { deckNotesOf, orderDeckWords, parseDeckNote } from './deck';
import { PackBuildError } from './errors';
import { extraWords } from './extra';
import { buildGrammarItem, buildGrammarPoint, grammarIndex, grammarReportSection, grammarSources } from './grammar';
import { kanjiCurriculum, kanjiItems, parseKanjiMeaningOverrides } from './kanji';
import { readKanjidicGz } from './kanjidic';
import { buildReading, lessonImageReader, readingSources } from './readings';
import { renderBuildReport, type ReadingReportRow } from './report';

export interface BuildPaths {
  readonly deck: string;
  readonly gsrRoot: string;
  readonly kanjidicGz: string;
  readonly overridesDir: string;
}
/** The CLI passes the counts of the fork on 2026-12-20 (317 kanji, 30 readings, 214 grammar items, 2,222 cues). */
export interface BuildOptions {
  readonly builtAt: string;
  readonly expectedKanjiCount?: number;
  readonly expectedReadingCount?: number;
  readonly expectedGrammarCount?: number;
  readonly expectedGrammarCues?: number;
}
export interface BuildOutput {
  readonly pack: ContentPack;
  readonly report: BuildReport;
  readonly reportMarkdown: string;
}

/** `git -C dir rev-parse HEAD`, null on any failure. */
export function gitHead(dir: string): string | null {
  // Only a checkout of its own: git would otherwise answer with the HEAD of an enclosing repository (e.g. Flashcardo's).
  if (!existsSync(join(dir, '.git'))) return null;
  try {
    const out = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return /^[0-9a-f]{40}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

/** Reads an optional override file; a missing file is an empty map. */
function readOverrides<T>(path: string, parse: (text: string) => ReadonlyMap<string, T>): ReadonlyMap<string, T> {
  return existsSync(path) ? parse(readFileSync(path, 'utf8')) : new Map();
}

export async function buildContentPack(paths: BuildPaths, options: BuildOptions): Promise<BuildOutput> {
  // Deck words (T-2-04).
  const deckBytes = readFileSync(paths.deck);
  const { notes, ignored } = deckNotesOf(await readApkg(paths.deck));
  const deckWords = orderDeckWords(notes.map(parseDeckNote));

  // Kanji (T-2-05).
  const curriculum = kanjiCurriculum(listLessonPages(join(paths.gsrRoot, 'lessons-3rd')));
  if (options.expectedKanjiCount !== undefined && curriculum.length !== options.expectedKanjiCount) {
    throw new PackBuildError(
      `expected ${options.expectedKanjiCount} kanji, found ${curriculum.length}`,
      'kanji curriculum',
    );
  }
  const { kanjidic, sha256: kanjidicSha256 } = readKanjidicGz(paths.kanjidicGz);
  const meaningOverrides = readOverrides(join(paths.overridesDir, 'kanji-meanings.json'), parseKanjiMeaningOverrides);
  const furiganaOverrides = readOverrides(join(paths.overridesDir, 'furigana.json'), parseFuriganaOverrides);
  const kanji = kanjiItems(curriculum, kanjidic, meaningOverrides);

  // Extra Lessons words (T-2-06).
  const deckKeys = new Set(deckWords.map((w) => wordKey(w.written, w.reading)));
  const extra = extraWords(readJisho(join(paths.gsrRoot, 'resources', 'javascript', 'jisho.js')), deckKeys);

  // Readings (T-6-02, ADR-018).
  const readImage = lessonImageReader(paths.gsrRoot);
  const builtReadings = readingSources(paths.gsrRoot).map((source, order) => buildReading(source, order, readImage));
  if (options.expectedReadingCount !== undefined && builtReadings.length !== options.expectedReadingCount) {
    throw new PackBuildError(
      `expected ${options.expectedReadingCount} readings, found ${builtReadings.length}`,
      'reading pages',
    );
  }
  const readingRows: ReadingReportRow[] = builtReadings.map(({ entry, dropped }) => ({
    id: entry.id,
    lesson: entry.lesson,
    auto: entry.blanks.filter((b) => b.kind === 'auto').length,
    self: entry.blanks.filter((b) => b.kind === 'self').length,
    free: entry.blanks.filter((b) => b.kind === 'free').length,
    pictures: Object.keys(entry.images).length,
    dropped: dropped.buttons + dropped.icons,
  }));

  // Grammar (T-7-02, ADR-020): one item per page with a multiple-choice variant, and the index sections they link.
  const grammar = buildGrammar(paths.gsrRoot, readImage);
  const expect = (expected: number | undefined, found: number, what: string): void => {
    if (expected !== undefined && found !== expected) {
      throw new PackBuildError(`expected ${String(expected)} ${what}, found ${String(found)}`, 'grammar pages');
    }
  };
  expect(options.expectedGrammarCount, grammar?.items.length ?? 0, 'grammar items');
  expect(options.expectedGrammarCues, grammar?.items.reduce((s, i) => s + i.cues.length, 0) ?? 0, 'grammar cues');

  const { pack, report } = assemblePack({
    readings: builtReadings.map((r) => r.entry),
    ...(grammar === null ? {} : { grammar: grammar.items, grammarPoints: grammar.points }),
    deckWords,
    extraWords: extra.words,
    kanji: kanji.items,
    kanjidic,
    furiganaOverrides,
    sources: {
      deck: {
        file: basename(paths.deck),
        sha256: createHash('sha256').update(deckBytes).digest('hex'),
        notes: notes.length,
      },
      gsr: { commit: gitHead(paths.gsrRoot) },
      kanjidic: { sha256: kanjidicSha256, created: kanjidic.created },
    },
    builtAt: options.builtAt,
    counts: {
      kanjiMeaningsFromOverride: kanji.counts.fromOverride,
      kanjiMeaningsFromFork: kanji.counts.fromFork,
      kanjiMeaningsFromKanjidic: kanji.counts.fromKanjidic,
      extraSkippedAsDeckWord: extra.skippedAsDeckWord,
      extraMergedDuplicates: extra.mergedDuplicates,
      extraIgnoredEntries: extra.ignoredEntries,
      deckNotesOfOtherTypes: ignored,
      ...(grammar === null
        ? {}
        : {
            grammarItems: grammar.items.length,
            grammarPoints: grammar.points.length,
            grammarCues: grammar.items.reduce((s, i) => s + i.cues.length, 0),
            grammarLeftOut: grammar.leftOut.length,
          }),
    },
  });
  const grammarLines =
    grammar === null ? [] : grammarReportSection(grammar.rows, grammar.leftOut, grammar.points.length);
  return { pack, report, reportMarkdown: [renderBuildReport(report, pack, readingRows), ...grammarLines].join('\n') };
}

/** The grammar items and points of the fork; null when the fork has no grammar pages (a pack below version 3). */
function buildGrammar(gsrRoot: string, readImage: (file: string) => Buffer) {
  const { sources, leftOut } = grammarSources(gsrRoot);
  if (sources.length === 0) return null;
  const indexPath = join(gsrRoot, 'lessons-3rd', 'appendix', 'grammar-index', 'index.html');
  if (!existsSync(indexPath)) throw new PackBuildError('the grammar index page is missing', 'grammar index');
  const index = grammarIndex(readFileSync(indexPath, 'utf8'));
  const built = sources.map((source) => buildGrammarItem(source, index, readImage));
  const items = built.map((b) => b.item);
  const linked = [...new Set(items.flatMap((i) => (i.pointId === undefined ? [] : [i.pointId])))];
  const points = linked.map((id) => {
    const section = index.get(id);
    if (section === undefined) throw new PackBuildError(`missing grammar-index section "${id}"`, 'grammar index');
    return buildGrammarPoint(section);
  });
  return { items, points, leftOut, rows: built.map((b) => b.report) };
}
