/**
 * The reading extractor (ADR-018, docs/architecture.md §15.1): the fork's reading pages become `ReadingEntry` values,
 * a safe node tree with blanks and pictures. PC only; nothing here runs in the app.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReadingBlank, ReadingEntry, ReadingNode, ReadingRole, ReadingTag } from '../../../src/content/schema';
import { listLessonPages } from '../gsr';
import { RE_DIGIT, RE_JAPANESE, RE_LATIN } from '../text';
import { PackBuildError } from './errors';

export interface ReadingSource {
  readonly lesson: number;
  readonly slug: string;
  readonly title: string;
  readonly keywords: string;
  readonly info: string;
  readonly quizlet: string;
}
export interface Dropped {
  buttons: number;
  icons: number;
}
export interface ReadingBuild {
  readonly entry: ReadingEntry;
  readonly dropped: Readonly<Dropped>;
}

/** Longest Japanese answer graded automatically (R41.1). */
const AUTO_MAX_CHARS = 15;
const TAGS: Readonly<Record<string, ReadingTag>> = {
  div: 'div',
  p: 'p',
  span: 'span',
  ul: 'ul',
  li: 'li',
  table: 'table',
  tr: 'tr',
  td: 'td',
  small: 'small',
  b: 'b',
  strong: 'b',
  i: 'i',
  em: 'i',
  h2: 'h',
  h3: 'h',
  h4: 'h',
  // ADR-020 §1: a link keeps its text only; struck, underlined and numbered text keep their meaning.
  a: 'span',
  strike: 's',
  s: 's',
  u: 'u',
  ol: 'ol',
};
const BLOCKS: ReadonlySet<string> = new Set(['div', 'p', 'h', 'ul', 'ol', 'li', 'table', 'tr', 'td', 'hr']);
const ROLE_OF_CLASS: Readonly<Record<string, ReadingRole>> = {
  'text-passage': 'passage',
  'vertical-text': 'vertical',
  'vocab-key': 'glossary',
  problem: 'problem',
  'inner-problem': 'problem',
  'inline-problem': 'problem',
  sectionDesc3rd: 'section',
  'section-desc': 'section',
  sectionNumber3rd: 'number',
  'bubble-number': 'number',
  'columns-2': 'columns',
  center: 'center',
  'big-label': 'label',
  label: 'label',
  // ADR-020 §1 (grammar pages and the grammar index).
  'main-color': 'emphasis',
  example: 'example',
  'box-color': 'box',
  't-bold': 'bold',
};
const MIME: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
};
const BLANK = '\u0000';
const PICTURE = '\u0001';
/** Any blank or picture marker in a run of text. */
const MARKER = new RegExp(`[${BLANK}${PICTURE}]`);

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};
function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name.startsWith('#x') || name.startsWith('#X')) return String.fromCodePoint(parseInt(name.slice(2), 16));
    if (name.startsWith('#')) return String.fromCodePoint(parseInt(name.slice(1), 10));
    return ENTITIES[name.toLowerCase()] ?? whole;
  });
}

/** Tags removed (furigana text with them), entities decoded, whitespace collapsed, trimmed. */
export function plain(html: string): string {
  return decode(html.replace(/<rt>[\s\S]*?<\/rt>/gi, '').replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every form of a text with `%(x/y)` groups: all groups are expanded, the first group varying slowest. */
function expand(text: string): string[] {
  const match = /%\(([^)]*)\)/.exec(text);
  if (!match) return [text];
  const before = text.slice(0, match.index);
  const rest = expand(text.slice(match.index + match[0].length));
  return (match[1] ?? '').split('/').flatMap((option) => rest.map((tail) => before + option + tail));
}

export function blankKind(firstAccepted: string | undefined): ReadingBlank['kind'] {
  const t = firstAccepted === undefined ? '' : plain(firstAccepted);
  if (t === '') return 'free';
  if (/^[A-Za-z]$/.test(t) || /^[OX○×◯✕]$/i.test(t)) return 'auto';
  if (RE_JAPANESE.test(t)) return t.length <= AUTO_MAX_CHARS ? 'auto' : 'self';
  if (RE_LATIN.test(t)) return 'self';
  return RE_DIGIT.test(t) ? 'auto' : 'self';
}

/** GSR's `{…}` syntax (docs/discovery/gsr-report.md §4, genki.js): ANSWER|HINT|FLAG, FLAG = the last segment. */
export function parseBlank(raw: string): ReadingBlank {
  const data = raw.split('|');
  const answer = data[0] ?? '';
  const hint = data[1] ?? '';
  let flagAt = -1;
  for (let i = data.length - 1; i >= 2; i--) {
    if ((data[i] ?? '') !== '') {
      flagAt = i;
      break;
    }
  }
  const flag = (flagAt === -1 ? '' : (data[flagAt] ?? '')).split(';');
  const head = flag[0] ?? '';
  const option = (name: string): string | undefined =>
    flag.find((f) => f.startsWith(`${name}:`))?.slice(name.length + 1);
  const raws = head === 'answer' ? data.slice(0, flagAt) : [answer];
  const accepted =
    answer.trim() === '' ? [] : [...new Set(raws.flatMap((r) => expand(r).map(plain)).filter((a) => a !== ''))];
  const kind = accepted.length === 0 ? 'free' : blankKind(accepted[0]);
  const blank: { -readonly [K in keyof ReadingBlank]: ReadingBlank[K] } = {
    kind,
    accepted: kind === 'free' ? [] : accepted,
  };
  // genki.js shows HINT beside the field unless the flag names answer, furigana or placeholder; a `hint:` option is
  // shown too. Its placeholder text is the `placeholder:` option, or HINT under a bare `placeholder` flag. The app has
  // one hint, shown in the field: the first of these.
  const besideHint = option('hint') ?? (hint !== '' && !/answer|furigana|placeholder/.test(head) ? hint : undefined);
  const placeholder = option('placeholder') ?? (head === 'placeholder' && hint !== '' ? hint : undefined);
  const shownHint = besideHint ?? placeholder;
  if (shownHint !== undefined && plain(shownHint) !== '') blank.hint = plain(shownHint);
  if (head === 'furigana' && plain(hint) !== '') blank.furigana = plain(hint);
  const width = Number(option('width'));
  if (Number.isFinite(width) && width > 0) blank.width = Math.min(800, Math.max(20, Math.round(width)));
  return blank;
}

type Frame =
  | {
      readonly kind: 'element';
      readonly name: string;
      readonly node: { t: ReadingTag; c: ReadingNode[]; roles?: ReadingRole[]; span?: number };
    }
  | { readonly kind: 'root'; readonly name: ''; readonly node: { c: ReadingNode[] } }
  | { readonly kind: 'drop'; readonly name: string }
  /** `depth`: rubies opened inside this one; their base and reading join this one's. */
  | { readonly kind: 'ruby'; readonly name: 'ruby'; base: string; rt: string; inRt: boolean; depth: number };

function attributes(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of text.matchAll(/([a-zA-Z-]+)\s*=\s*"([^"]*)"/g)) out.set((m[1] ?? '').toLowerCase(), m[2] ?? '');
  return out;
}

const isInline = (node: ReadingNode | undefined): boolean =>
  node === undefined ? false : typeof node === 'string' || !BLOCKS.has(node.t);

/** Joins neighbouring texts; a space between blocks, or at either end, is dropped. */
function tidy(children: ReadingNode[]): ReadingNode[] {
  const joined: ReadingNode[] = [];
  for (const child of children) {
    const last = joined[joined.length - 1];
    if (typeof child === 'string' && typeof last === 'string') joined[joined.length - 1] = last + child;
    else joined.push(child);
  }
  return joined.filter((child, i) => {
    if (typeof child !== 'string') return true;
    if (child === '') return false;
    if (child.trim() !== '' || child.includes('\u00a0') || child.includes('\u3000')) return true;
    return isInline(joined[i - 1]) && isInline(joined[i + 1]);
  });
}

/** What `htmlToNodes` reads in braces: `blanks` receives the `{…}` blanks (null: braces stay text, ADR-018 §2), and
 *  `pictures` turns `{!IMG|file|alt}` into a picture node (ADR-020 §5: grammar cues have pictures but no blanks). */
export interface NodeOptions {
  readonly blanks: ReadingBlank[] | null;
  readonly pictures: boolean;
}

/** HTML → nodes (ADR-018 §2, ADR-020 §1). An unknown tag throws, naming `where`. */
export function htmlToNodes(
  html: string,
  where: string,
  options: NodeOptions,
  dropped: Dropped = { buttons: 0, icons: 0 },
): ReadingNode[] {
  const { blanks } = options;
  const pictures: { file: string; alt: string }[] = [];
  const marked =
    blanks === null && !options.pictures
      ? html
      : html.replace(/\{([^{}]*)\}/g, (whole, inner: string) => {
          const data = inner.split('|');
          if (data[0] === '!IMG' && options.pictures) {
            pictures.push({ file: data[1] ?? '', alt: plain(data[2] ?? '') });
            return `${PICTURE}${pictures.length - 1}${PICTURE}`;
          }
          if (blanks === null) return whole;
          if (/^!/.test(data[0] ?? '')) return '';
          blanks.push(parseBlank(inner));
          return `${BLANK}${blanks.length - 1}${BLANK}`;
        });

  const root: Frame = { kind: 'root', name: '', node: { c: [] } };
  const stack: Frame[] = [root];
  const top = (): Frame => stack[stack.length - 1] ?? root;
  const append = (node: ReadingNode): void => {
    const frame = top();
    if (frame.kind === 'element' || frame.kind === 'root') frame.node.c.push(node);
  };
  const appendText = (text: string): void => {
    const frame = top();
    if ((frame.kind === 'drop' || frame.kind === 'ruby') && MARKER.test(text)) {
      // A blank or picture there would be lost (ruby text and dropped markup keep no nodes): fail and say where.
      const inside = stack.find((f) => f.kind === 'drop' || f.kind === 'ruby')?.name ?? frame.name;
      throw new PackBuildError(`a blank or picture inside <${inside}> in ${where}`, where);
    }
    if (frame.kind === 'drop') return;
    const collapsed = decode(text.replace(/[ \t\r\n]+/g, ' '));
    if (frame.kind === 'ruby') {
      if (frame.inRt) frame.rt += collapsed;
      else frame.base += collapsed;
      return;
    }
    for (const part of collapsed.split(new RegExp(`(${BLANK}\\d+${BLANK}|${PICTURE}\\d+${PICTURE})`))) {
      if (part.startsWith(BLANK)) append({ t: 'blank', n: Number(part.slice(1, -1)) });
      else if (part.startsWith(PICTURE)) {
        const picture = pictures[Number(part.slice(1, -1))];
        if (picture) append({ t: 'img', file: picture.file, alt: picture.alt });
      } else if (part !== '') append(part);
    }
  };
  const close = (name: string): void => {
    const at = stack.map((f) => f.name).lastIndexOf(name);
    if (at <= 0) return; // a stray close tag
    while (stack.length > at) {
      const frame = stack.pop() as Frame;
      if (frame.kind === 'ruby') {
        const base = frame.base.trim();
        const rt = frame.rt.trim();
        if (base !== '') append(rt === '' ? base : { t: 'ruby', base, rt });
      } else if (frame.kind === 'element') {
        frame.node.c = tidy(frame.node.c);
        append(frame.node);
      }
    }
  };

  for (const m of marked.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)|</g)) {
    const [whole, slash, rawName, rawAttrs, text] = m;
    if (whole.startsWith('<!--')) continue;
    if (text !== undefined) {
      appendText(text);
      continue;
    }
    if (rawName === undefined) {
      appendText(whole); // a lone "<"
      continue;
    }
    const name = rawName.toLowerCase();
    if (slash === '/') {
      const frame = top();
      if (frame.kind === 'ruby') {
        // Markup inside a ruby is not kept, so its closing tags must not close an outer element (ADR-020 §1).
        if (name === 'rt') frame.inRt = false;
        else if (name === 'ruby' && frame.depth > 0) frame.depth -= 1;
        else if (name === 'ruby') close(name);
      } else close(name);
      continue;
    }
    const frame = top();
    if (frame.kind === 'drop') {
      if (name !== 'br' && name !== 'hr' && !/\/\s*$/.test(rawAttrs ?? '')) stack.push({ kind: 'drop', name });
      continue;
    }
    if (frame.kind === 'ruby') {
      if (name === 'rt') frame.inRt = true;
      else if (name === 'rp') stack.push({ kind: 'drop', name });
      else if (name === 'ruby') frame.depth += 1;
      continue;
    }
    const attrs = attributes(rawAttrs ?? '');
    const classes = (attrs.get('class') ?? '').split(/\s+/).filter(Boolean);
    if (name === 'br') append({ t: 'br' });
    else if (name === 'hr') append({ t: 'hr', c: [] });
    else if (name === 'button') {
      dropped.buttons += 1;
      stack.push({ kind: 'drop', name });
    } else if (name === 'i' && classes.includes('fa')) {
      dropped.icons += 1;
      stack.push({ kind: 'drop', name });
    } else if (name === 'ruby') stack.push({ kind: 'ruby', name: 'ruby', base: '', rt: '', inRt: false, depth: 0 });
    else {
      const tag = TAGS[name];
      if (tag === undefined) throw new PackBuildError(`unknown tag <${name}> in ${where}`, where);
      const roles = [...new Set(classes.map((c) => ROLE_OF_CLASS[c]).filter((r): r is ReadingRole => r !== undefined))];
      if (/text-align\s*:\s*right/.test(attrs.get('style') ?? '') && !roles.includes('right')) roles.push('right');
      const node: { t: ReadingTag; c: ReadingNode[]; roles?: ReadingRole[]; span?: number } = { t: tag, c: [] };
      if (roles.length > 0) node.roles = roles;
      // A tree has no cells merged over rows; dropping the attribute would shift the next row's cells.
      if (Number(attrs.get('rowspan') ?? 1) !== 1) throw new PackBuildError(`a cell with a rowspan in ${where}`, where);
      const span = Number(attrs.get('colspan'));
      if (tag === 'td' && Number.isInteger(span) && span > 1) node.span = span;
      stack.push({ kind: 'element', name, node });
    }
  }
  // An open ruby took in everything after it, markup included: nothing past it can be trusted.
  if (stack.some((f) => f.kind === 'ruby')) throw new PackBuildError(`a <ruby> is not closed in ${where}`, where);
  while (stack.length > 1) close(top().name);
  return tidy(root.node.c);
}

function picturesOf(nodes: readonly ReadingNode[], into: Set<string>): Set<string> {
  for (const node of nodes) {
    if (typeof node === 'string') continue;
    if (node.t === 'img') into.add(node.file);
    else if ('c' in node) picturesOf(node.c, into);
  }
  return into;
}

/** The pictures of the trees as data URLs (ADR-018 §4): a plain PNG, JPEG or GIF file name, read by `readImage`. */
export function imagesOf(
  trees: readonly (readonly ReadingNode[])[],
  where: string,
  readImage: (file: string) => Buffer,
): Record<string, string> {
  const files = new Set<string>();
  for (const tree of trees) picturesOf(tree, files);
  const images: Record<string, string> = {};
  for (const file of files) {
    const mime = MIME[file.split('.').pop()?.toLowerCase() ?? ''];
    if (!/^[A-Za-z0-9._-]+$/.test(file) || mime === undefined) {
      throw new PackBuildError(`picture "${file}" is not a plain PNG, JPEG or GIF file name in ${where}`, where);
    }
    images[file] = `data:${mime};base64,${readImage(file).toString('base64')}`;
  }
  return images;
}

/**
 * The book pages and problems of a page's `keywords`, e.g. "page 46, problem I-A" or "pages 47–48, problems II-A, II-B";
 * empty without a book page. The part letter matters: exercises of one problem share their title and page.
 */
export function bookRef(keywords: string): string {
  const all = (pattern: RegExp): string[] => [...new Set([...keywords.matchAll(pattern)].map((m) => m[1] ?? ''))];
  const pages = all(/\bpage (\d+)/gi);
  const problems = all(/\bproblem ([IVXLC]+(?:-[A-Z])?)\b/g);
  const [first] = pages;
  if (first === undefined) return '';
  const where = pages.length === 1 ? `page ${first}` : `pages ${first}–${pages.at(-1) ?? first}`;
  if (problems.length === 0) return where;
  return `${where}, ${problems.length === 1 ? 'problem' : 'problems'} ${problems.join(', ')}`;
}

export function buildReading(source: ReadingSource, order: number, readImage: (file: string) => Buffer): ReadingBuild {
  const where = `L${source.lesson} ${source.slug}`;
  const dropped: Dropped = { buttons: 0, icons: 0 };
  const blanks: ReadingBlank[] = [];
  const body = htmlToNodes(source.quizlet, where, { blanks, pictures: true }, dropped);
  // Genki.lang placeholders (a shared instruction the page does not spell out) give no instructions.
  const info = source.info.startsWith('[Genki.lang.') ? '' : source.info;
  const instructions = htmlToNodes(info, where, { blanks: null, pictures: false }, dropped);
  const images = imagesOf([body], where, readImage);
  const title = source.title.replace(/^Reading Exerci[cs]e\s*[:：]\s*/i, '').trim();
  return {
    entry: {
      id: `reading:${source.lesson}-${source.slug}`,
      lesson: source.lesson,
      order,
      title: title === '' ? source.title : title,
      ref: bookRef(source.keywords),
      instructions,
      body,
      blanks,
      images,
    },
    dropped,
  };
}

/** The fork's reading pages (title "Reading Exercise: …"), in Genki order (lesson, then page number). */
export function readingSources(gsrRoot: string): ReadingSource[] {
  return listLessonPages(join(gsrRoot, 'lessons-3rd'))
    .filter((p) => /^Reading Exerci/i.test(p.title))
    .map((p) => {
      const where = `L${p.lesson} ${p.slug}`;
      if (p.quiz === null) throw new PackBuildError(`the reading page could not be read: ${p.evalError ?? '?'}`, where);
      if (typeof p.quiz.quizlet !== 'string')
        throw new PackBuildError('the reading quizlet is not one HTML text', where);
      return {
        lesson: p.lesson,
        slug: p.slug,
        title: p.title,
        keywords: p.keywords,
        info: typeof p.quiz.info === 'string' ? p.quiz.info : '',
        quizlet: p.quiz.quizlet,
      };
    });
}

/** Reads a picture of the fork's `resources/images/lesson-images/`; a missing one fails the build (ADR-018 §4). */
export function lessonImageReader(gsrRoot: string): (file: string) => Buffer {
  return (file) => {
    const path = join(gsrRoot, 'resources', 'images', 'lesson-images', file);
    if (!/^[A-Za-z0-9._-]+$/.test(file) || !existsSync(path)) {
      throw new PackBuildError(`missing picture "${file}"`, 'reading pictures');
    }
    return readFileSync(path);
  };
}
