/**
 * Repository content guard (ADR-004; R24, US-1.6.1, US-1.6.2, US-1.6.5).
 *
 * Pure path rules plus the git collection that feeds them. The guard checks every path in the git index and every path
 * ever committed on HEAD's history, so a forbidden file that was committed and later deleted still fails.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

export type GuardRule =
  | 'content-src'
  | 'content-pack'
  | 'anki-deck'
  | 'deck-media'
  | 'fixture-undeclared'
  | 'fixture-generator-missing'
  | 'fixture-manifest-invalid';

export interface GuardViolation {
  readonly path: string;
  readonly rule: GuardRule;
  readonly message: string;
}

export interface FixtureEntry {
  readonly file: string; // repo-relative, e.g. "tests/fixtures/mini-deck.apkg-like.json"
  readonly generator: string; // repo-relative path of the script that generates it
  readonly description: string; // one line, what is synthetic about it
}
export interface FixtureManifest {
  readonly fixtures: readonly FixtureEntry[];
}

const FIXTURES_DIR = 'tests/fixtures/';
const MANIFEST_PATH = 'tests/fixtures/MANIFEST.json';
const FIXTURES_README_PATH = 'tests/fixtures/README.md';

const CONTENT_PACK_NAME = /^content-pack.*\.json$/i;
const ANKI_EXTENSIONS: ReadonlySet<string> = new Set(['.apkg', '.colpkg', '.anki2', '.anki21', '.anki21b']);
const MEDIA_EXTENSIONS: ReadonlySet<string> = new Set([
  '.mp3',
  '.ogg',
  '.wav',
  '.m4a',
  '.webm',
  '.webp',
  '.jpg',
  '.jpeg',
  '.gif',
]);
const PNG_ALLOWED_PREFIXES: readonly string[] = ['public/', 'tests/e2e/__screenshots__/'];

const UNTRACK_HINT =
  'remove it from the index with git rm --cached (if it was committed, the history must be rewritten)';

function violation(path: string, rule: GuardRule, message: string): GuardViolation {
  return { path, rule, message };
}

/** Path rules content-src, content-pack, anki-deck, deck-media. Paths are repo-relative with '/' separators. */
export function findForbiddenPaths(paths: readonly string[]): GuardViolation[] {
  const violations: GuardViolation[] = [];
  for (const path of paths) {
    const p = path.toLowerCase();
    const extension = posix.extname(p);
    if (p === 'content-src' || p.startsWith('content-src/')) {
      violations.push(violation(path, 'content-src', `content-src/ is private content; ${UNTRACK_HINT}`));
    }
    if (CONTENT_PACK_NAME.test(posix.basename(p))) {
      violations.push(
        violation(
          path,
          'content-pack',
          `content packs hold copyrighted content and are never committed; ${UNTRACK_HINT}`,
        ),
      );
    }
    if (ANKI_EXTENSIONS.has(extension)) {
      violations.push(violation(path, 'anki-deck', `Anki deck files are never committed; ${UNTRACK_HINT}`));
    }
    if (MEDIA_EXTENSIONS.has(extension)) {
      violations.push(
        violation(path, 'deck-media', `${extension} media look like deck audio or pictures; ${UNTRACK_HINT}`),
      );
    } else if (extension === '.png' && !PNG_ALLOWED_PREFIXES.some((prefix) => p.startsWith(prefix))) {
      violations.push(
        violation(
          path,
          'deck-media',
          `PNG files are allowed only under public/ and tests/e2e/__screenshots__/; move it there or ${UNTRACK_HINT}`,
        ),
      );
    }
  }
  return violations;
}

/** Fixture rules. `trackedPaths` = paths currently in the index; `manifest` = parsed MANIFEST.json or null if absent/invalid. */
export function checkFixtures(trackedPaths: readonly string[], manifest: FixtureManifest | null): GuardViolation[] {
  const violations: GuardViolation[] = [];
  const tracked = new Set(trackedPaths);
  if (manifest === null && tracked.has(MANIFEST_PATH)) {
    violations.push(
      violation(
        MANIFEST_PATH,
        'fixture-manifest-invalid',
        'MANIFEST.json must be {"fixtures": [...]} where each entry has non-empty strings file, generator and description',
      ),
    );
  }
  const declared = new Set((manifest?.fixtures ?? []).map((entry) => entry.file));
  for (const path of trackedPaths) {
    if (!path.toLowerCase().startsWith(FIXTURES_DIR) || path === MANIFEST_PATH || path === FIXTURES_README_PATH) {
      continue;
    }
    if (!declared.has(path)) {
      violations.push(
        violation(
          path,
          'fixture-undeclared',
          `every file in tests/fixtures/ must be declared in ${MANIFEST_PATH} with the script that generates it`,
        ),
      );
    }
  }
  for (const entry of manifest?.fixtures ?? []) {
    if (!tracked.has(entry.generator)) {
      violations.push(
        violation(
          entry.file,
          'fixture-generator-missing',
          `its generator ${entry.generator} is not a tracked file; commit the generator or fix the path in ${MANIFEST_PATH}`,
        ),
      );
    }
  }
  return violations;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Parses MANIFEST.json text; returns null when the text is not a valid FixtureManifest. */
export function parseFixtureManifest(text: string): FixtureManifest | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data) || !Array.isArray(data.fixtures)) {
    return null;
  }
  const fixtures: FixtureEntry[] = [];
  for (const entry of data.fixtures as unknown[]) {
    if (
      !isRecord(entry) ||
      !isNonEmptyString(entry.file) ||
      !isNonEmptyString(entry.generator) ||
      !isNonEmptyString(entry.description)
    ) {
      return null;
    }
    fixtures.push({ file: entry.file, generator: entry.generator, description: entry.description });
  }
  return { fixtures };
}

function git(repoDir: string, args: readonly string[]): Buffer {
  return execFileSync('git', ['-c', 'core.quotepath=false', ...args], {
    cwd: repoDir,
    encoding: 'buffer',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function splitNul(output: Buffer): string[] {
  return output
    .toString('utf8')
    .split('\0')
    .map((entry) => entry.replace(/^\n+/, ''))
    .filter((entry) => entry !== '');
}

function hasHead(repoDir: string): boolean {
  try {
    git(repoDir, ['rev-parse', '--verify', '--quiet', 'HEAD']);
    return true;
  } catch {
    return false;
  }
}

function toplevel(repoDir: string): string {
  let output: Buffer;
  try {
    output = git(repoDir, ['rev-parse', '--show-toplevel']);
  } catch (error) {
    throw new Error(`not a git work tree: ${repoDir}`, { cause: error });
  }
  return output.toString('utf8').trim();
}

/** Collects repo-relative paths: `tracked` = the git index, `all` = index ∪ every path in HEAD's history. */
export function collectPaths(repoDir: string): { tracked: string[]; all: string[] } {
  const root = toplevel(repoDir);
  const tracked = [...new Set(splitNul(git(root, ['ls-files', '-z'])))];
  // Explicit options so user settings (log.showRoot, diff.renames, diff.relative) cannot hide paths (ADR-004).
  const historyArgs = [
    ...['-c', 'log.showRoot=true', 'log', '--root', '--no-renames', '--no-relative'],
    ...['--format=', '--name-only', '-z', '-m', 'HEAD'],
  ];
  const history = hasHead(root) ? splitNul(git(root, historyArgs)) : [];
  const all = [...new Set([...tracked, ...history])];
  return { tracked, all };
}

/** '\0' sorts before every path character, so this key orders by path, then by rule. */
function sortKey(found: GuardViolation): string {
  return `${found.path}\0${found.rule}`;
}

/** Collects paths with git (index ∪ history of HEAD), reads tests/fixtures/MANIFEST.json, runs every rule.
 *  Result sorted by path then rule, de-duplicated. Throws if `repoDir` is not a git work tree. */
export function runGuard(repoDir: string): GuardViolation[] {
  const root = toplevel(repoDir);
  const { tracked, all } = collectPaths(root);
  const manifestFile = join(root, MANIFEST_PATH);
  const manifest = existsSync(manifestFile) ? parseFixtureManifest(readFileSync(manifestFile, 'utf8')) : null;
  const unique = new Map<string, GuardViolation>();
  for (const found of [...findForbiddenPaths(all), ...checkFixtures(tracked, manifest)]) {
    const key = sortKey(found);
    if (!unique.has(key)) unique.set(key, found);
  }
  // Keys are unique after de-duplication, so the comparator never sees a tie.
  return [...unique.values()].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : 1));
}
