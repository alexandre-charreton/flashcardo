/**
 * The grammar extractor (ADR-020 §5–§8, docs/architecture.md §16): the fork's grammar pages become grammar items (one
 * per page with a multiple-choice variant) and the grammar-index sections they link become grammar points. PC only;
 * nothing here runs in the app.
 */
import { join } from 'node:path';
import type { GrammarItem, GrammarPoint } from '../../../src/domain/items';
import type { RichNode } from '../../../src/domain/richText';
import { listLessonPages, type QuizConfig } from '../gsr';
import { PackBuildError } from './errors';
import { bookRef, htmlToNodes, imagesOf, plain, type Dropped } from './readings';

export interface GrammarSource {
  readonly lesson: number;
  readonly slug: string;
  readonly title: string;
  readonly keywords: string;
  readonly quiz: QuizConfig;
}

/** One `<h3 id>` section of the grammar index: its heading without number and page data, and its raw body. */
export interface GrammarIndexSection {
  readonly id: string;
  readonly title: string;
  readonly ref: string;
  readonly html: string;
}

/** One grammar item in the build report: its id and counts only (R24). */
export interface GrammarReportRow {
  readonly id: string;
  readonly lesson: number;
  readonly cues: number;
  readonly options: number;
  /** Cues with more than one option marked correct (decisions.md 2026-12-20). */
  readonly severalCorrect: number;
  /** Read-only `{ text }` blocks of the multiple-choice variant, skipped. */
  readonly textBlocks: number;
  readonly pictures: number;
  /** Buttons and icons removed. */
  readonly dropped: number;
  readonly instruction: boolean;
  readonly linked: boolean;
}

const MIN_OPTIONS = 2;
const MAX_OPTIONS = 6;
/** `{!GRI|label|section id}`: a link into the grammar index (genki.js shows the label as a link). */
const GRI = /\{!GRI\|([^|{}]*)\|([^|{}]*)\}/g;

const typesOf = (quiz: QuizConfig): unknown[] => (Array.isArray(quiz.type) ? quiz.type : [quiz.type]);

/** The index of the multiple-choice variant, or -1. */
function multiIndex(quiz: QuizConfig): number {
  return typesOf(quiz).indexOf('multi');
}

/** The fork's grammar pages in Genki order, and the pages left out (no multiple-choice variant), as "L<n> <slug>". */
export function grammarSources(gsrRoot: string): { sources: GrammarSource[]; leftOut: string[] } {
  const sources: GrammarSource[] = [];
  const leftOut: string[] = [];
  for (const page of listLessonPages(join(gsrRoot, 'lessons-3rd')).filter((p) => /^grammar/.test(p.slug))) {
    const where = `L${String(page.lesson)} ${page.slug}`;
    if (page.quiz === null) {
      throw new PackBuildError(`the grammar page could not be read: ${page.evalError ?? '?'} (${where})`, where);
    }
    if (multiIndex(page.quiz) < 0) leftOut.push(where);
    else
      sources.push({
        lesson: page.lesson,
        slug: page.slug,
        title: page.title,
        keywords: page.keywords,
        quiz: page.quiz,
      });
  }
  return { sources, leftOut };
}

/** The sections of the grammar index page, by id. A section's body runs to the next heading or script. */
export function grammarIndex(html: string): Map<string, GrammarIndexSection> {
  const sections = new Map<string, GrammarIndexSection>();
  const heads = [...html.matchAll(/<h3\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h3>/gi)];
  for (const head of heads) {
    const id = head[1] ?? '';
    if (sections.has(id)) throw new PackBuildError(`the grammar index has the section "${id}" twice`, 'grammar index');
    const start = (head.index ?? 0) + head[0].length;
    const next = /<h[23]\b|<script\b|<\/body>/i.exec(html.slice(start));
    const inner = head[2] ?? '';
    const pageData = /<span class="page-data">([\s\S]*?)<\/span>/i.exec(inner);
    sections.set(id, {
      id,
      title: plain(inner.replace(/<span class="page-data">[\s\S]*?<\/span>/i, '')).replace(/^\d+\.\s*/, ''),
      ref: plain(pageData?.[1] ?? ''),
      html: html.slice(start, next === null ? undefined : start + next.index),
    });
  }
  return sections;
}

/** A grammar point (ADR-020 §3) from its index section; the lesson comes from the id (`l<n>-p<nn>`). */
export function buildGrammarPoint(
  section: GrammarIndexSection,
  dropped: Dropped = { buttons: 0, icons: 0 },
): GrammarPoint {
  const where = `grammar index ${section.id}`;
  const lesson = /^l(\d+)-p\d+$/.exec(section.id)?.[1];
  if (lesson === undefined)
    throw new PackBuildError(`a grammar page links "${section.id}", which is not a grammar point`, where);
  return {
    id: section.id,
    lesson: Number(lesson),
    title: section.title,
    ref: section.ref,
    body: htmlToNodes(section.html, where, { blanks: null, pictures: false }, dropped),
  };
}

/** The page title without its "Exercice:" and "Lesson n" prefixes (R52.4.1, for a page without a link). */
function pageTitle(title: string): string {
  const short = title
    .replace(/^Exerci[cs]e\s*[:：]\s*/i, '')
    .replace(/^Le(?:ss|ç)on\s+\d+\s*[:：-]?\s*/i, '')
    .trim();
  return short === '' ? title.trim() : short;
}

/** Whether a tree shows anything: a picture, or text other than spaces. */
const showsSomething = (nodes: readonly RichNode[]): boolean =>
  nodes.some((node) => {
    if (typeof node === 'string') return node.trim() !== '';
    if (node.t === 'img' || node.t === 'ruby') return true;
    return 'c' in node && showsSomething(node.c);
  });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * One grammar item (ADR-020 §2, §5) from a page with a multiple-choice variant. `index` gives the linked section's
 * heading as the title (R52.4.1). A damaged page fails the build and names the page (R24).
 */
export function buildGrammarItem(
  source: GrammarSource,
  index: ReadonlyMap<string, GrammarIndexSection>,
  readImage: (file: string) => Buffer,
): { item: Omit<GrammarItem, 'order'>; report: GrammarReportRow } {
  const where = `L${String(source.lesson)} ${source.slug}`;
  const fail = (message: string): never => {
    throw new PackBuildError(`${message} in ${where}`, where);
  };
  if (!/^[a-z0-9-]+$/.test(source.slug)) fail(`"${source.slug}" is not a plain page name`);
  const at = multiIndex(source.quiz);
  const variant: unknown = Array.isArray(source.quiz.type)
    ? (source.quiz.quizlet as unknown[] | undefined)?.[at]
    : source.quiz.quizlet;
  if (!Array.isArray(variant)) return fail('the multiple-choice variant is not a list');

  // The instruction is the variant's own `info`; a Genki.lang placeholder is a shared text the page does not spell out.
  const info: unknown = Array.isArray(source.quiz.info) ? source.quiz.info[at] : source.quiz.info;
  const raw = typeof info === 'string' ? info.replace(/\[Genki\.lang\.[^\]]*\]/g, '') : '';
  const links: string[] = [];
  const withLabels = raw.replace(GRI, (_whole, label: string, id: string) => {
    links.push(id);
    return label;
  });
  for (const id of links) if (!index.has(id)) fail(`a link to the missing grammar-index section "${id}"`);
  const dropped: Dropped = { buttons: 0, icons: 0 };
  const instruction = htmlToNodes(withLabels, where, { blanks: null, pictures: false }, dropped);

  let textBlocks = 0;
  let severalCorrect = 0;
  const cues: GrammarItem['cues'][number][] = [];
  variant.forEach((entry: unknown, n) => {
    if (isRecord(entry) && typeof entry.text === 'string' && entry.answers === undefined) {
      textBlocks += 1;
      return;
    }
    const answers = isRecord(entry) ? entry.answers : undefined;
    if (!isRecord(entry) || typeof entry.question !== 'string' || !Array.isArray(answers)) {
      return fail(`cue ${String(n + 1)} is not a question with options`);
    }
    const label = `cue ${String(cues.length + 1)}`;
    if (answers.length < MIN_OPTIONS || answers.length > MAX_OPTIONS || answers.some((a) => typeof a !== 'string')) {
      return fail(`${String(MIN_OPTIONS)} to ${String(MAX_OPTIONS)} options in ${label} are needed`);
    }
    const correct: number[] = [];
    const options: RichNode[][] = (answers as string[]).map((answer, i) => {
      // genki.js: a leading "A" marks a correct option, a leading "!" a wrong one that starts with "A".
      if (answer.startsWith('A')) correct.push(i);
      const text = answer.startsWith('A') || answer.startsWith('!') ? answer.slice(1) : answer;
      return htmlToNodes(text, where, { blanks: null, pictures: false }, dropped);
    });
    const empty = options.findIndex((option) => !showsSomething(option));
    if (empty >= 0) fail(`option ${String(empty + 1)} of ${label} is empty`);
    const prompt = htmlToNodes(entry.question, where, { blanks: null, pictures: true }, dropped);
    if (!showsSomething(prompt)) fail(`${label} has no text or picture`);
    if (correct.length === 0) fail(`no option marked correct in ${label}`);
    if (correct.length === options.length) fail(`only correct options in ${label}`);
    if (correct.length > 1) severalCorrect += 1;
    cues.push({ prompt, options, correct });
  });
  if (cues.length === 0) fail('no multiple-choice cue');

  const pointId = links[0];
  const images = imagesOf(
    cues.map((c) => c.prompt),
    where,
    readImage,
  );
  const item: Omit<GrammarItem, 'order'> = {
    id: `lesson:gr:${String(source.lesson)}-${source.slug}`,
    category: 'lesson',
    subtype: 'grammar',
    lesson: source.lesson,
    title: pointId === undefined ? pageTitle(source.title) : (index.get(pointId)?.title ?? pageTitle(source.title)),
    ...(pointId === undefined ? {} : { pointId }),
    ref: bookRef(source.keywords),
    instruction,
    cues,
    images,
  };
  return {
    item,
    report: {
      id: item.id,
      lesson: item.lesson,
      cues: cues.length,
      options: cues.reduce((sum, c) => sum + c.options.length, 0),
      severalCorrect,
      textBlocks,
      pictures: Object.keys(images).length,
      dropped: dropped.buttons + dropped.icons,
      instruction: instruction.length > 0,
      linked: pointId !== undefined,
    },
  };
}

const bullets = (items: readonly string[]): string[] => (items.length > 0 ? items.map((i) => `- ${i}`) : ['None.']);

/** The grammar part of the build report (ADR-020 §8): ids and counts only, never page text (R24). */
export function grammarReportSection(
  rows: readonly GrammarReportRow[],
  leftOut: readonly string[],
  points: number,
): string[] {
  const yes = (flag: boolean): string => (flag ? 'yes' : 'no');
  type Counted = 'cues' | 'options' | 'severalCorrect' | 'textBlocks' | 'pictures' | 'dropped';
  const sum = (key: Counted): number => rows.reduce((s, r) => s + r[key], 0);
  return [
    `## Grammar (${String(rows.length)} items, ${String(points)} points)`,
    '',
    '| Item | Lesson | Cues | Options | Several correct | Text blocks | Pictures | Dropped | Instruction | Link |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.id} | ${String(r.lesson)} | ${String(r.cues)} | ${String(r.options)} | ${String(r.severalCorrect)} | ` +
        `${String(r.textBlocks)} | ${String(r.pictures)} | ${String(r.dropped)} | ${yes(r.instruction)} | ${yes(r.linked)} |`,
    ),
    `| Total | | ${String(sum('cues'))} | ${String(sum('options'))} | ${String(sum('severalCorrect'))} | ` +
      `${String(sum('textBlocks'))} | ${String(sum('pictures'))} | ${String(sum('dropped'))} | | |`,
    '',
    '### Left out (no multiple-choice variant)',
    '',
    ...bullets(leftOut),
    '',
    '### Without an instruction',
    '',
    ...bullets(rows.filter((r) => !r.instruction).map((r) => r.id)),
    '',
    '### Without a grammar-index link',
    '',
    ...bullets(rows.filter((r) => !r.linked).map((r) => r.id)),
    '',
  ];
}
