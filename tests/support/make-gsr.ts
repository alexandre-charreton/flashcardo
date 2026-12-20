/**
 * Synthetic GSR (Genki Study Resources fork) tree for tests (docs/architecture.md §10.7, T-2-05).
 *
 * Writes exercise pages shaped like the fork's (an inline `<script>Genki.generateQuiz({...});</script>` after the
 * library scripts) and a `jisho.js`. Callers pass invented values only: nothing is copied from the fork (R24). No
 * generated file is ever committed: tests write into a temp dir.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { JishoEntry } from '../../tools/lib/gsr';

export interface SyntheticKanjiPage {
  readonly lesson: number;
  readonly quizlet: Readonly<Record<string, string>>;
  /** Default 'readings'. */
  readonly kind?: 'readings' | 'meanings';
}

/** A reading page (ADR-018): written as lessons-3rd/lesson-<n>/<slug>/index.html with type 'fill'. */
export interface SyntheticReadingPage {
  readonly lesson: number;
  readonly slug: string;
  /** Without the "Reading Exercise: " prefix, which is added. */
  readonly title: string;
  readonly keywords: string;
  readonly info: string;
  readonly quizlet: string;
}

export interface SyntheticGsr {
  readonly kanjiPages?: readonly SyntheticKanjiPage[];
  readonly jisho?: readonly JishoEntry[];
  readonly readingPages?: readonly SyntheticReadingPage[];
  /** Written to resources/images/lesson-images/<file>. */
  readonly pictures?: Readonly<Record<string, Buffer>>;
}

function readingHtml(page: SyntheticReadingPage): string {
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Reading Exercise: ${page.title} - Leçon ${page.lesson} | Synthetic</title>
    <meta name="keywords" content="${page.keywords}" />
  </head>
  <body>
    <script>Genki.generateQuiz({
      type : 'fill',
      info : ${JSON.stringify(page.info)},
      quizlet : ${JSON.stringify(page.quizlet)}
    });</script>
  </body>
</html>
`;
}

function pageHtml(lesson: number, page: SyntheticKanjiPage): string {
  const kind = page.kind ?? 'readings';
  const flag = kind === 'readings' ? 'readings : true,' : 'meanings : true,';
  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>Synthetic kanji ${kind} - Leçon ${lesson} | Synthetic</title>
    <meta name="description" content="Synthetic kanji ${kind} page" />
    <meta name="keywords" content="synthetic" />
  </head>
  <body>
    <div id="exercise">Synthetic</div>
    <script src="../../../resources/javascript/genki.min.js"></script>
    <script>Genki.generateQuiz({
      format : 'kanji',
      type : ['drag', 'multi'],
      info : [Genki.lang.kanji_${kind}_multi, Genki.lang.kanji_${kind}_drag],
      ${flag}
      quizlet : ${JSON.stringify(page.quizlet, null, 2)}
    });</script>
  </body>
</html>
`;
}

/** Writes <root>/lessons-3rd/lesson-<n>/literacy-<k>/index.html (inline <script>Genki.generateQuiz({...})</script>,
 *  with format: 'kanji' and readings: true or meanings: true by `kind`; k = 1, 2, … in array order per lesson)
 *  and <root>/resources/javascript/jisho.js (`Genki.jisho = { … };`). Returns root. */
export function writeGsrTree(root: string, gsr: SyntheticGsr): string {
  const perLesson = new Map<number, number>();
  for (const page of gsr.kanjiPages ?? []) {
    const k = (perLesson.get(page.lesson) ?? 0) + 1;
    perLesson.set(page.lesson, k);
    const dir = join(root, 'lessons-3rd', `lesson-${page.lesson}`, `literacy-${k}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), pageHtml(page.lesson, page), 'utf8');
  }
  for (const page of gsr.readingPages ?? []) {
    const dir = join(root, 'lessons-3rd', `lesson-${page.lesson}`, page.slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), readingHtml(page), 'utf8');
  }
  const pictureDir = join(root, 'resources', 'images', 'lesson-images');
  for (const [file, bytes] of Object.entries(gsr.pictures ?? {})) {
    mkdirSync(pictureDir, { recursive: true });
    writeFileSync(join(pictureDir, file), bytes);
  }
  const jisho: Record<string, JishoEntry[]> = {};
  for (const entry of gsr.jisho ?? []) (jisho[entry.ja] ??= []).push(entry);
  const jsDir = join(root, 'resources', 'javascript');
  mkdirSync(jsDir, { recursive: true });
  writeFileSync(
    join(jsDir, 'jisho.js'),
    `// Synthetic dictionary for tests\nGenki.jisho = ${JSON.stringify(jisho, null, 2)};\n`,
    'utf8',
  );
  return root;
}
