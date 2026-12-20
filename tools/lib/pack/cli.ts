/**
 * Argument and path handling of `npm run build-content-pack` (docs/architecture.md §10.3). The build reads private
 * sources and writes only into git-ignored content-src/ (R24).
 */
import { existsSync, readdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';

export interface CliArgs {
  readonly deck?: string;
  readonly out: string;
}

const OPTIONS = ['--deck', '--out'] as const;

/** Parses `--deck <file>` and `--out <dir>` (default '<repo>/content-src/build'); throws on unknown arguments.
 *  Relative paths are resolved against the repo root. */
export function parseBuildArgs(argv: readonly string[], repoRoot: string): CliArgs {
  const values: Partial<Record<(typeof OPTIONS)[number], string>> = {};
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i] ?? '';
    const option = OPTIONS.find((o) => o === name);
    if (!option) throw new Error(`unknown argument "${name}" (use --deck <file> and --out <dir>)`);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`${option} needs a value`);
    values[option] = resolve(repoRoot, value);
    i++;
  }
  const out = values['--out'] ?? join(repoRoot, 'content-src', 'build');
  return values['--deck'] === undefined ? { out } : { deck: values['--deck'], out };
}

/** Throws unless `dir` resolves inside `<repoRoot>/content-src/` (the build never writes into a tracked folder, R24). */
export function assertInsideContentSrc(dir: string, repoRoot: string): void {
  const contentSrc = join(repoRoot, 'content-src');
  const rel = relative(contentSrc, resolve(repoRoot, dir));
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`the output folder must be inside ${contentSrc} (got ${resolve(repoRoot, dir)})`);
  }
}

/** The single *.apkg in content-src/decks/, or throws (none / several). */
export function findDeck(repoRoot: string): string {
  const dir = join(repoRoot, 'content-src', 'decks');
  const decks = existsSync(dir) ? readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.apkg')) : [];
  const [only, ...others] = decks;
  if (!only) throw new Error(`no .apkg file in ${dir}: put the Genki vocabulary deck there`);
  if (others.length > 0) throw new Error(`several .apkg files in ${dir}: choose one with --deck <file>`);
  return join(dir, only);
}
