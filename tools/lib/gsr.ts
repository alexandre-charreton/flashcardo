/**
 * Helpers to read Genki Study Resources (GSR) exercise pages.
 *
 * Every exercise page ends with an inline script `Genki.generateQuiz({...});` whose argument is a
 * JS object literal built with string concatenation, `Genki.lang.*` references and
 * `Genki.getAlts(...)` calls. We evaluate that single statement in a `node:vm` context whose only
 * global is a stub `Genki` object that records the argument. No GSR library code is executed.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

/**
 * Port of `Genki.getAlts` (resources/javascript/genki.js). Given a template where each `{…}` group
 * is the default text and a `|`-separated list of substitutes (one per group, by position), returns
 * all 2^n combinations where each group is either kept or replaced by its substitute.
 * With `arrayOnly` false it returns the GSR inline syntax `%(alt1/alt2/…)|`.
 */
export function getAlts(str: string, alt: string, arrayOnly?: boolean): string | string[] {
  const subs = alt.split('|');
  const length = subs.length;
  const permutations = 2 ** length;
  const results: string[] = [];
  for (let i = 0; i < permutations; ++i) {
    let bitIndex = 0;
    const result = str.replace(/\{(.*?)\}/g, (_match: string, p1: string) => {
      const subIndex = bitIndex++;
      const bit = length - 1 - subIndex;
      return (1 << bit) & i ? (subs[subIndex] ?? '') : p1;
    });
    results.push(result);
  }
  return arrayOnly ? results : `%(${results.join('/')})|`;
}

/** The object passed to Genki.generateQuiz. Shapes differ per `type`/`format`. */
export interface QuizConfig {
  format?: string;
  type?: string | string[];
  info?: unknown;
  quizlet?: unknown;
  readings?: boolean;
  meanings?: boolean;
  [k: string]: unknown;
}

export interface GsrPage {
  lesson: number;
  slug: string;
  path: string;
  title: string;
  description: string;
  keywords: string;
  source: string;
  usesGetAlts: boolean;
  quiz: QuizConfig | null;
  evalError: string | null;
}

function meta(html: string, name: string): string {
  const m = new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html);
  return m?.[1] ?? '';
}

export function evalQuiz(code: string): QuizConfig {
  let captured: QuizConfig | null = null;
  const langProxy = new Proxy(
    {},
    {
      get: (_t, key) => `[Genki.lang.${String(key)}]`,
    },
  );
  const Genki = {
    lang: langProxy,
    getAlts,
    generateQuiz: (o: QuizConfig): void => {
      captured = o;
    },
  };
  vm.runInNewContext(code, { Genki, GenkiLang: 'en', storageOK: false }, { timeout: 2000 });
  if (!captured) throw new Error('generateQuiz was not called');
  return captured;
}

export function readPage(lesson: number, slug: string, path: string): GsrPage {
  const html = readFileSync(path, 'utf8');
  const title = (/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '')
    .replace(/\s*-\s*Le[çc]on \d+.*$/, '')
    .replace(/\s*\|.*$/, '');
  // the inline (no src) script block that calls generateQuiz; some pages wrap it in an IIFE
  const source =
    [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
      .map((m) => m[1] ?? '')
      .find((s) => s.includes('Genki.generateQuiz(')) ?? '';
  let quiz: QuizConfig | null = null;
  let evalError: string | null = null;
  if (source) {
    try {
      quiz = evalQuiz(source);
    } catch (e) {
      evalError = e instanceof Error ? e.message : String(e);
    }
  } else {
    evalError = 'no generateQuiz script';
  }
  return {
    lesson,
    slug,
    path,
    title,
    description: meta(html, 'description'),
    keywords: meta(html, 'keywords'),
    source,
    usesGetAlts: /getAlts\(/.test(source),
    quiz,
    evalError,
  };
}

export function listLessonPages(root: string): GsrPage[] {
  const pages: GsrPage[] = [];
  for (let lesson = 0; lesson <= 23; lesson++) {
    const dir = join(root, `lesson-${lesson}`);
    if (!existsSync(dir)) continue;
    for (const slug of readdirSync(dir).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
      const p = join(dir, slug, 'index.html');
      if (statSync(join(dir, slug)).isDirectory() && existsSync(p)) pages.push(readPage(lesson, slug, p));
    }
  }
  return pages;
}

/** Evaluates resources/javascript/jisho.js and returns the dictionary entries. */
export interface JishoEntry {
  ja: string;
  en: string;
  v?: string;
  l: string;
}

export function readJisho(path: string): JishoEntry[] {
  const code = readFileSync(path, 'utf8');
  const Genki: { jisho?: Record<string, JishoEntry[]> } = {};
  vm.runInNewContext(code, { Genki }, { timeout: 5000 });
  return Object.values(Genki.jisho ?? {}).flat();
}

/** Splits a quizlet HTML string into `{…}` blank tokens (excluding !IMG/!AUDIO/!GRI/!PLAY directives). */
export function blanksOf(html: string): string[][] {
  const out: string[][] = [];
  for (const m of html.matchAll(/\{([^{}]*)\}/g)) {
    const data = (m[1] ?? '').split('|');
    if (/^!(IMG|AUDIO|GRI|PLAY)$/.test(data[0] ?? '')) continue;
    out.push(data);
  }
  return out;
}

/** Returns the inner HTML of every element whose class list contains `cls` (non-nested divs/p). */
export function blocksWithClass(html: string, cls: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<(div|p)\\b[^>]*class="[^"]*\\b${cls}\\b[^"]*"[^>]*>`, 'g');
  for (const m of html.matchAll(re)) {
    const tag = m[1] ?? 'div';
    const start = (m.index ?? 0) + m[0].length;
    // walk forward to the matching close tag, counting nested same-name tags
    let depth = 1;
    const tagRe = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g');
    tagRe.lastIndex = start;
    let end = html.length;
    for (let t = tagRe.exec(html); t; t = tagRe.exec(html)) {
      depth += t[1] === '/' ? -1 : 1;
      if (depth === 0) {
        end = t.index;
        break;
      }
    }
    out.push(html.slice(start, end));
  }
  return out;
}
