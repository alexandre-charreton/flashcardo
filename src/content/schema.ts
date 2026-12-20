/**
 * Content pack, schema v2 (docs/architecture.md §10.2, §15.1; ADR-006, ADR-010, ADR-018). Version 1 packs (no
 * readings) are still accepted.
 *
 * The single schema shared by the PC build (`tools/`) and the app's importer. Objects are strict: unknown fields are
 * rejected. Cross-item rules (unique ids, id/source agreement, gap-free order, furigana consistency) live in the pack's
 * `superRefine`.
 */
import { z } from 'zod';
import { KANJI_LESSON_MIN, LESSON_MAX, LESSON_MIN, type RubySegment } from '../domain/items';

export const PACK_FORMAT = 'flashcardo-content-pack';
/** The version the build writes. The schema also accepts version 1 (a pack without readings). */
export const PACK_SCHEMA_VERSION = 2;
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [1, 2];
export const MAX_PACK_BYTES = 64 * 1024 * 1024;
/** Hiragana (ぁ…ゖ) and the long-vowel mark, at least one character (R27). */
export const HIRAGANA_READING = /^[\u3041-\u3096ー]+$/u;

const KANJI_ID = /^kanji:.$/u;
const DECK_ID = /^lesson:deck:\d+$/;
const EXTRA_ID = /^lesson:(ue|rw):[0-9a-f]{12}$/;
const SHA256_HEX = /^[0-9a-f]{64}$/;

const nonEmpty = z.string().min(1);
/** A meaning: non-empty, no leading or trailing whitespace. */
const meaning = z
  .string()
  .min(1)
  .refine((s) => s.trim() === s, 'must not start or end with spaces');
const order = z.number().int().nonnegative();

export const RubySegmentSchema: z.ZodType<RubySegment> = z.strictObject({
  text: nonEmpty,
  ruby: nonEmpty.optional(),
  mark: z.literal(true).optional(),
});

export const WrittenSegmentSchema = z.strictObject({
  text: nonEmpty,
  reading: nonEmpty.optional(),
  kanji: z.array(z.string()),
});

export const KanjiItemSchema = z.strictObject({
  id: z.string().regex(KANJI_ID, 'must be "kanji:" followed by one character'),
  category: z.literal('kanji'),
  subtype: z.literal('kanji'),
  lesson: z.number().int().min(KANJI_LESSON_MIN).max(LESSON_MAX),
  order,
  kanji: z.string().refine((s) => [...s].length === 1, 'must be exactly one character'),
  on: z.array(z.string().regex(HIRAGANA_READING, 'readings must be hiragana')),
  kun: z.array(z.string().regex(HIRAGANA_READING, 'readings must be hiragana')),
  meanings: z.array(meaning).min(1).max(3),
});

export const LessonItemSchema = z.strictObject({
  id: z.string().refine((s) => DECK_ID.test(s) || EXTRA_ID.test(s), 'must be a Lessons item id'),
  category: z.literal('lesson'),
  subtype: z.enum(['vocab', 'expression']),
  lesson: z.number().int().min(LESSON_MIN).max(LESSON_MAX),
  order,
  source: z.enum(['deck', 'ue', 'rw']),
  written: nonEmpty,
  reading: nonEmpty,
  meanings: z.array(meaning).min(1),
  hints: z.array(z.string()),
  transitivity: z.enum(['tr', 'intr']).optional(),
  pos: z.string().optional(),
  kanji: z.array(z.string()),
  furigana: z.array(WrittenSegmentSchema),
  example: z.strictObject({ jp: z.array(RubySegmentSchema), en: z.string() }).optional(),
});

// The compile-time check that parsed items fit KanjiItem/LessonItem lives in tests/unit/content/schema.test.ts.

// ---------- Readings (ADR-018) ----------
export const READING_TAGS = [
  'div',
  'p',
  'span',
  'h',
  'b',
  'i',
  'small',
  'ul',
  'li',
  'table',
  'tr',
  'td',
  'hr',
] as const;
export const READING_ROLES = [
  'passage',
  'vertical',
  'glossary',
  'problem',
  'section',
  'number',
  'columns',
  'center',
  'right',
  'label',
] as const;
export type ReadingTag = (typeof READING_TAGS)[number];
export type ReadingRole = (typeof READING_ROLES)[number];
export type ReadingNode =
  | string
  | { readonly t: 'ruby'; readonly base: string; readonly rt: string }
  | { readonly t: 'br' }
  | { readonly t: 'blank'; readonly n: number }
  | { readonly t: 'img'; readonly file: string; readonly alt: string }
  | {
      readonly t: ReadingTag;
      readonly c: readonly ReadingNode[];
      readonly roles?: readonly ReadingRole[];
      readonly span?: number;
    };
export const MAX_READING_DEPTH = 16;
export const MAX_READING_NODES = 20_000;
export const MAX_READING_CHARS = 200_000;
export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

const READING_ID = /^reading:([1-9]|1\d|2[0-3])-[a-z0-9-]+$/;
const PICTURE_URL = /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const TAGS: ReadonlySet<string> = new Set(READING_TAGS);
const ROLES: ReadonlySet<string> = new Set(READING_ROLES);

/** Checked by hand in the entry's superRefine (an iterative walk), so a deep tree cannot overflow the stack. */
const nodeList = z.custom<readonly ReadingNode[]>((value) => Array.isArray(value), 'must be a list of nodes');

export const ReadingBlankSchema = z
  .strictObject({
    kind: z.enum(['auto', 'self', 'free']),
    accepted: z.array(nonEmpty).max(4096),
    hint: nonEmpty.optional(),
    furigana: nonEmpty.optional(),
    width: z.number().int().min(20).max(800).optional(),
  })
  .refine(
    (b) => (b.kind === 'free') === (b.accepted.length === 0),
    'an ungraded blank has no accepted answer, and every other blank has at least one',
  );
export type ReadingBlank = z.infer<typeof ReadingBlankSchema>;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const onlyKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(value).every((k) => keys.includes(k));
const text = (value: unknown): boolean => typeof value === 'string' && value.length > 0;

/** Every problem of one node (not its children), or null when it is fine. */
function nodeProblem(node: unknown, blanks: number, images: Readonly<Record<string, string>>): string | null {
  if (typeof node === 'string') return null;
  if (!isPlainObject(node) || typeof node.t !== 'string') return 'a node must be a text or an object with "t"';
  switch (node.t) {
    case 'ruby':
      return onlyKeys(node, ['t', 'base', 'rt']) && text(node.base) && text(node.rt)
        ? null
        : 'a ruby needs base and rt';
    case 'br':
      return onlyKeys(node, ['t']) ? null : 'a line break has no other field';
    case 'blank':
      if (!onlyKeys(node, ['t', 'n']) || !Number.isInteger(node.n)) return 'a blank needs its number n';
      return (node.n as number) >= 0 && (node.n as number) < blanks
        ? null
        : `blank ${String(node.n)} is not in the list`;
    case 'img':
      if (!onlyKeys(node, ['t', 'file', 'alt']) || !text(node.file) || typeof node.alt !== 'string')
        return 'a picture needs file and alt';
      return Object.hasOwn(images, node.file as string) ? null : `picture "${String(node.file)}" is not in images`;
    default: {
      if (!TAGS.has(node.t)) return `unknown tag "${node.t}"`;
      if (!onlyKeys(node, ['t', 'c', 'roles', 'span'])) return `a ${node.t} has only c, roles and span`;
      if (!Array.isArray(node.c)) return `a ${node.t} needs its children c`;
      if (node.roles !== undefined && !(Array.isArray(node.roles) && node.roles.every((r) => ROLES.has(String(r)))))
        return `unknown role in ${JSON.stringify(node.roles)}`;
      if (node.span !== undefined && !(node.t === 'td' && Number.isInteger(node.span) && (node.span as number) >= 1))
        return 'span is a whole number, on a td only';
      return null;
    }
  }
}

/** Walks instructions and body without recursion: shape, depth, size, blanks and pictures (ADR-018 §2). */
function readingTreeIssues(entry: {
  readonly instructions: readonly ReadingNode[];
  readonly body: readonly ReadingNode[];
  readonly blanks: readonly unknown[];
  readonly images: Readonly<Record<string, string>>;
}): Issue[] {
  const issues: Issue[] = [];
  let nodes = 0;
  let chars = 0;
  const placed = new Map<number, number>();
  for (const field of ['instructions', 'body'] as const) {
    const stack: { node: unknown; depth: number; path: (string | number)[] }[] = entry[field]
      .map((node, i) => ({ node: node, depth: 1, path: [field, i] }))
      .reverse();
    while (stack.length > 0) {
      const { node, depth, path } = stack.pop() as (typeof stack)[number];
      nodes += 1;
      if (nodes > MAX_READING_NODES)
        return [...issues, { message: `more than ${MAX_READING_NODES} nodes`, path: [field] }];
      if (depth > MAX_READING_DEPTH) {
        issues.push({ message: `the tree is deeper than ${MAX_READING_DEPTH} levels`, path });
        continue;
      }
      const problem = nodeProblem(node, entry.blanks.length, entry.images);
      if (problem !== null) {
        issues.push({ message: problem, path });
        continue;
      }
      if (typeof node === 'string') {
        chars += node.length;
        continue;
      }
      const object = node as Record<string, unknown>;
      if (object.t === 'blank') placed.set(object.n as number, (placed.get(object.n as number) ?? 0) + 1);
      for (const key of ['base', 'rt', 'alt'] as const)
        if (typeof object[key] === 'string') chars += object[key].length;
      if (Array.isArray(object.c)) {
        for (let i = object.c.length - 1; i >= 0; i--)
          stack.push({ node: object.c[i] as unknown, depth: depth + 1, path: [...path, 'c', i] });
      }
    }
  }
  if (chars > MAX_READING_CHARS) issues.push({ message: `more than ${MAX_READING_CHARS} characters`, path: [] });
  for (let n = 0; n < entry.blanks.length; n++) {
    if (placed.get(n) !== 1) issues.push({ message: `blank ${n} must appear exactly once`, path: ['blanks', n] });
  }
  return issues;
}

export const ReadingEntrySchema = z
  .strictObject({
    id: z.string().regex(READING_ID, 'must be "reading:<lesson>-<slug>"'),
    lesson: z.number().int().min(1).max(LESSON_MAX),
    order,
    title: nonEmpty,
    ref: z.string(),
    instructions: nodeList,
    body: nodeList,
    blanks: z.array(ReadingBlankSchema).max(1000),
    images: z.record(
      z.string().min(1).max(200),
      z
        .string()
        .regex(PICTURE_URL, 'must be a base64 PNG, JPEG or GIF data URL')
        .refine((url) => url.length * 0.75 <= MAX_PICTURE_BYTES * 1.01, 'picture over 2 MiB'),
    ),
  })
  .superRefine((entry, ctx) => {
    for (const issue of readingTreeIssues(entry)) ctx.addIssue({ code: 'custom', ...issue });
  });
export type ReadingEntry = z.infer<typeof ReadingEntrySchema>;

export const PackSourcesSchema = z.strictObject({
  deck: z.strictObject({ file: nonEmpty, sha256: z.string().regex(SHA256_HEX), notes: z.number().int().nonnegative() }),
  gsr: z.strictObject({ commit: nonEmpty.nullable() }),
  kanjidic: z.strictObject({ sha256: z.string().regex(SHA256_HEX), created: nonEmpty.nullable() }),
});

type Issue = { readonly message: string; readonly path: (string | number)[] };

function orderIssues(name: 'kanji' | 'lessons' | 'readings', items: readonly { readonly order: number }[]): Issue[] {
  const sorted = items.map((i) => i.order).sort((a, b) => a - b);
  return sorted.every((o, i) => o === i)
    ? []
    : [{ message: `order must run from 0 to ${items.length - 1} without gaps`, path: [name] }];
}

function lessonIssues(item: z.infer<typeof LessonItemSchema>, i: number): Issue[] {
  const issues: Issue[] = [];
  // A malformed id is already reported by LessonItemSchema; only well-formed ids are checked against the source.
  const wellFormed = DECK_ID.test(item.id) || EXTRA_ID.test(item.id);
  const idMatchesSource = item.source === 'deck' ? DECK_ID.test(item.id) : item.id.startsWith(`lesson:${item.source}:`);
  if (wellFormed && !idMatchesSource) {
    issues.push({ message: `id must start with "lesson:${item.source}:"`, path: ['lessons', i, 'id'] });
  }
  if (item.furigana.map((s) => s.text).join('') !== item.written) {
    issues.push({ message: 'furigana segments must spell the written form exactly', path: ['lessons', i, 'furigana'] });
  }
  item.furigana.forEach((s, j) => {
    if ((s.reading !== undefined) !== s.kanji.length > 0) {
      issues.push({
        message: 'a segment has a reading exactly when it covers kanji',
        path: ['lessons', i, 'furigana', j],
      });
    }
  });
  return issues;
}

export const ContentPackSchema = z
  .strictObject({
    format: z.literal(PACK_FORMAT),
    schemaVersion: z.union([z.literal(1), z.literal(2)]),
    packId: z.string().regex(SHA256_HEX, 'must be 64 hex characters'),
    builtAt: z.iso.datetime(),
    sources: PackSourcesSchema,
    counts: z.record(z.string(), z.number().int().nonnegative()),
    kanji: z.array(KanjiItemSchema),
    lessons: z.array(LessonItemSchema),
    readings: z.array(ReadingEntrySchema).optional(),
  })
  .superRefine((pack, ctx) => {
    const issues: Issue[] = [];
    const seen = new Set<string>();
    const checkId = (id: string, path: Issue['path']): void => {
      if (seen.has(id)) issues.push({ message: `duplicate id "${id}"`, path });
      seen.add(id);
    };
    pack.kanji.forEach((k, i) => {
      checkId(k.id, ['kanji', i, 'id']);
      if (k.id !== `kanji:${k.kanji}`)
        issues.push({ message: `id must be "kanji:${k.kanji}"`, path: ['kanji', i, 'id'] });
    });
    pack.lessons.forEach((l, i) => {
      checkId(l.id, ['lessons', i, 'id']);
      issues.push(...lessonIssues(l, i));
    });
    issues.push(...orderIssues('kanji', pack.kanji), ...orderIssues('lessons', pack.lessons));
    if (pack.schemaVersion === 2 && pack.readings === undefined)
      issues.push({ message: 'readings are required in schema version 2', path: ['readings'] });
    if (pack.schemaVersion === 1 && pack.readings !== undefined)
      issues.push({ message: 'readings need schema version 2', path: ['readings'] });
    if (pack.readings !== undefined) {
      pack.readings.forEach((r, i) => {
        checkId(r.id, ['readings', i, 'id']);
      });
      issues.push(...orderIssues('readings', pack.readings));
    }
    for (const issue of issues) ctx.addIssue({ code: 'custom', ...issue });
  });

export type ContentPack = z.infer<typeof ContentPackSchema>;
export type PackSources = z.infer<typeof PackSourcesSchema>;

/**
 * Stable JSON used for packId: JSON.stringify({ kanji, lessons, readings }) (key order as built). Without readings
 * (a version 1 pack) it is the old input, so those ids do not change.
 */
export function packIdInput(pack: {
  readonly kanji: readonly unknown[];
  readonly lessons: readonly unknown[];
  readonly readings?: readonly unknown[];
}): string {
  return pack.readings === undefined
    ? JSON.stringify({ kanji: pack.kanji, lessons: pack.lessons })
    : JSON.stringify({ kanji: pack.kanji, lessons: pack.lessons, readings: pack.readings });
}
