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
/** The CLI passes expectedKanjiCount 317 and expectedReadingCount 30. */
export interface BuildOptions {
  readonly builtAt: string;
  readonly expectedKanjiCount?: number;
  readonly expectedReadingCount?: number;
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

  const { pack, report } = assemblePack({
    readings: builtReadings.map((r) => r.entry),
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
    },
  });
  return { pack, report, reportMarkdown: renderBuildReport(report, pack, readingRows) };
}
