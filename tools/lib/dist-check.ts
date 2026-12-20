/**
 * Published-app check (ADR-004; R24, US-1.6.3): the built app may contain only app code, within size and
 * Japanese-text budgets, so that no copied content can be published.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { CONTENT_SECURITY_POLICY } from '../../src/app/csp.js';
import { findForbiddenPaths, type GuardRule } from './guard.js';

export const DIST_RULES: {
  readonly allowedExtensions: readonly string[];
  readonly allowedJsonFiles: readonly string[];
  readonly textExtensions: readonly string[];
  readonly maxFileBytes: number;
  readonly maxTotalBytes: number;
  readonly maxKanji: number;
  readonly maxKana: number;
} = {
  allowedExtensions: ['.html', '.js', '.css', '.webmanifest', '.png', '.svg', '.json'],
  allowedJsonFiles: ['version.json'],
  textExtensions: ['.html', '.js', '.css', '.webmanifest', '.json', '.svg'],
  maxFileBytes: 1_048_576,
  maxTotalBytes: 3_145_728,
  maxKanji: 50,
  maxKana: 1_500,
};

export type DistRule =
  'extension' | 'json-file' | 'content-path' | 'file-size' | 'total-size' | 'kanji-budget' | 'kana-budget' | 'csp';
export interface DistFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}
export interface DistViolation {
  readonly path: string;
  readonly rule: DistRule;
  readonly message: string;
}

const CONTENT_RULES: ReadonlySet<GuardRule> = new Set(['content-src', 'content-pack', 'anki-deck']);
const KANJI = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/gu;
const KANA = /[\u3040-\u30FF]/gu;
const CSP_META = /<meta\s+http-equiv="content-security-policy"\s+content="([^"]*)"/giu;

/** The attribute value as the browser reads it (Vite writes quotes as entities). */
const decodeEntities = (text: string): string =>
  text.replaceAll('&#39;', "'").replaceAll('&apos;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');

/** ADR-017 §5: the page must carry exactly one policy, and it must be the app's. */
function cspProblem(html: string): string | null {
  const policies = [...html.matchAll(CSP_META)].map((m) => decodeEntities(m[1] ?? ''));
  if (policies.length !== 1) return `expected one Content-Security-Policy <meta>, found ${String(policies.length)}`;
  return policies[0] === CONTENT_SECURITY_POLICY ? null : "the Content-Security-Policy is not the app's policy";
}

/** Counts of the Japanese characters in all text files of a build. */
export function countJapanese(files: readonly DistFile[]): { kanji: number; kana: number } {
  const decoder = new TextDecoder();
  let kanji = 0;
  let kana = 0;
  for (const file of files) {
    if (!DIST_RULES.textExtensions.includes(posix.extname(file.path).toLowerCase())) continue;
    const text = decoder.decode(file.bytes);
    kanji += text.match(KANJI)?.length ?? 0;
    kana += text.match(KANA)?.length ?? 0;
  }
  return { kanji, kana };
}

export function checkDist(files: readonly DistFile[]): DistViolation[] {
  const violations: DistViolation[] = [];
  let total = 0;
  for (const file of files) {
    const extension = posix.extname(file.path).toLowerCase();
    const name = posix.basename(file.path).toLowerCase();
    total += file.bytes.length;
    if (!DIST_RULES.allowedExtensions.includes(extension)) {
      violations.push({
        path: file.path,
        rule: 'extension',
        message: `${extension || 'no extension'} is not an app file type (allowed: ${DIST_RULES.allowedExtensions.join(' ')})`,
      });
    } else if (extension === '.json' && !DIST_RULES.allowedJsonFiles.includes(name)) {
      violations.push({
        path: file.path,
        rule: 'json-file',
        message: `only ${DIST_RULES.allowedJsonFiles.join(', ')} may be published as JSON`,
      });
    }
    for (const found of findForbiddenPaths([file.path])) {
      if (CONTENT_RULES.has(found.rule)) {
        violations.push({ path: file.path, rule: 'content-path', message: `${found.rule}: ${found.message}` });
      }
    }
    if (file.path === 'index.html') {
      const problem = cspProblem(new TextDecoder().decode(file.bytes));
      if (problem !== null) violations.push({ path: file.path, rule: 'csp', message: problem });
    }
    if (file.bytes.length > DIST_RULES.maxFileBytes) {
      violations.push({
        path: file.path,
        rule: 'file-size',
        message: `${file.bytes.length} bytes is over the ${DIST_RULES.maxFileBytes}-byte limit per file`,
      });
    }
  }
  if (total > DIST_RULES.maxTotalBytes) {
    violations.push({
      path: '*',
      rule: 'total-size',
      message: `${total} bytes in total is over the ${DIST_RULES.maxTotalBytes}-byte limit`,
    });
  }
  const { kanji, kana } = countJapanese(files);
  if (kanji > DIST_RULES.maxKanji) {
    violations.push({
      path: '*',
      rule: 'kanji-budget',
      message: `${kanji} kanji found, the budget is ${DIST_RULES.maxKanji}; copied content may be in the build`,
    });
  }
  if (kana > DIST_RULES.maxKana) {
    violations.push({
      path: '*',
      rule: 'kana-budget',
      message: `${kana} kana found, the budget is ${DIST_RULES.maxKana}; copied content may be in the build`,
    });
  }
  return violations;
}

/** Every file under `dir`, recursively, with paths relative to `dir` and '/' separators, sorted by path. */
export function readDistFiles(dir: string): DistFile[] {
  const files: DistFile[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(join(dir, relative), { withFileTypes: true })) {
      const path = relative === '' ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) files.push({ path, bytes: readFileSync(join(dir, path)) });
    }
  };
  walk('');
  // Paths are unique, so the comparator never sees a tie.
  return files.sort((a, b) => (a.path < b.path ? -1 : 1));
}
