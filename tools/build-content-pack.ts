/**
 * `npm run build-content-pack [-- --deck <file>] [-- --out <dir>]` (T-2-08, docs/architecture.md §10.3).
 * Reads the private sources in content-src/ and writes content-pack.json and build-report.md into content-src/build/
 * (git-ignored, R24). Prints counts only.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXPECTED_KANJI_COUNT } from './lib/pack/kanji';

/** The fork's reading pages, lessons 1–23 (R38). */
const EXPECTED_READING_COUNT = 30;
/** The fork's grammar pages with a multiple-choice variant, and their cues (R30, ADR-020; probe of 2026-12-20). */
const EXPECTED_GRAMMAR_COUNT = 214;
const EXPECTED_GRAMMAR_CUES = 2222;
import { buildContentPack } from './lib/pack/build';
import { assertInsideContentSrc, findDeck, parseBuildArgs } from './lib/pack/cli';
import { PackBuildError } from './lib/pack/errors';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function main(): Promise<void> {
  const started = Date.now();
  const args = parseBuildArgs(process.argv.slice(2), repoRoot);
  assertInsideContentSrc(args.out, repoRoot);
  const contentSrc = join(repoRoot, 'content-src');
  const { pack, report, reportMarkdown } = await buildContentPack(
    {
      deck: args.deck ?? findDeck(repoRoot),
      gsrRoot: join(contentSrc, 'gsr'),
      kanjidicGz: join(contentSrc, 'kanjidic', 'kanjidic2.xml.gz'),
      overridesDir: join(contentSrc, 'overrides'),
    },
    {
      builtAt: new Date().toISOString(),
      expectedKanjiCount: EXPECTED_KANJI_COUNT,
      expectedReadingCount: EXPECTED_READING_COUNT,
      expectedGrammarCount: EXPECTED_GRAMMAR_COUNT,
      expectedGrammarCues: EXPECTED_GRAMMAR_CUES,
    },
  );
  mkdirSync(args.out, { recursive: true });
  const json = `${JSON.stringify(pack)}\n`;
  writeFileSync(join(args.out, 'content-pack.json'), json, 'utf8');
  writeFileSync(join(args.out, 'build-report.md'), reportMarkdown, 'utf8');
  for (const [key, value] of Object.entries(report.counts)) console.log(`${key}: ${value}`);
  for (const warning of report.warnings) console.log(`warning: ${warning}`);
  console.log(`Wrote ${join(args.out, 'content-pack.json')} (${Buffer.byteLength(json)} bytes) and build-report.md`);
  console.log(`pack id ${pack.packId}, ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

try {
  await main();
} catch (e) {
  if (e instanceof PackBuildError) console.error(`Build failed: ${e.message}${e.ref ? ` (${e.ref})` : ''}`);
  else console.error(`Build failed: ${(e as Error).message}`);
  process.exit(1);
}
