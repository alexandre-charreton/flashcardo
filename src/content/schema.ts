/**
 * Content pack, schema v4 (docs/architecture.md §10.2, §15.1, §16.1; ADR-006, ADR-010, ADR-018, ADR-020). Versions 1
 * (no readings), 2 (no grammar) and 3 (kanji without `alsoRead`) are still accepted.
 *
 * The single schema shared by the PC build (`tools/`) and the app's importer. Objects are strict: unknown fields are
 * rejected. Cross-item rules (unique ids, id/source agreement, gap-free order, furigana consistency) live in the pack's
 * `superRefine`.
 */
import { z } from 'zod';
import { KANJI_LESSON_MIN, LESSON_MAX, LESSON_MIN, type RubySegment } from '../domain/items';
import { RICH_ROLES, RICH_TAGS, type RichNode, type RichRole, type RichTag } from '../domain/richText';

export const PACK_FORMAT = 'flashcardo-content-pack';
/** The version the build writes. The schema also accepts the older versions. */
export const PACK_SCHEMA_VERSION = 4;
export const SUPPORTED_SCHEMA_VERSIONS: readonly number[] = [1, 2, 3, 4];
export const MAX_PACK_BYTES = 64 * 1024 * 1024;
/** Hiragana (ぁ…ゖ) and the long-vowel mark, at least one character (R27). */
export const HIRAGANA_READING = /^[\u3041-\u3096ー]+$/u;

const KANJI_ID = /^kanji:.$/u;
const DECK_ID = /^lesson:deck:\d+$/;
const EXTRA_ID = /^lesson:(ue|rw):[0-9a-f]{12}$/;
const GRAMMAR_ID = /^lesson:gr:([1-9]|1\d|2[0-3])-[a-z0-9-]+$/;
const POINT_ID = /^l([1-9]|1\d|2[0-3])-p\d{1,3}$/;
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
  /** Required from version 4 (R27). */
  alsoRead: z.array(z.string().regex(HIRAGANA_READING, 'readings must be hiragana')).optional(),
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
/** The rich-text tree of ADR-018, shared with grammar (ADR-020 §1); the names stay for the reading code. */
export const READING_TAGS = RICH_TAGS;
export const READING_ROLES = RICH_ROLES;
export type ReadingTag = RichTag;
export type ReadingRole = RichRole;
export type ReadingNode = RichNode;
export const MAX_READING_DEPTH = 16;
export const MAX_READING_NODES = 20_000;
export const MAX_READING_CHARS = 200_000;
export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;

const READING_ID = /^reading:([1-9]|1\d|2[0-3])-[a-z0-9-]+$/;
const PICTURE_URL = /^data:image\/(png|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/;
const TAGS: ReadonlySet<string> = new Set(RICH_TAGS);
const ROLES: ReadonlySet<string> = new Set(RICH_ROLES);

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

/**
 * Walks trees without recursion: shape, depth, size, blanks and pictures (ADR-018 §2, ADR-020 §1). The limits hold for
 * all the trees of one entry together. `blanks` is how many blank nodes may be placed (none outside readings).
 */
function treeIssues(
  trees: readonly { readonly path: (string | number)[]; readonly nodes: readonly unknown[] }[],
  blanks: number,
  images: Readonly<Record<string, string>>,
): { readonly issues: Issue[]; readonly placed: ReadonlyMap<number, number> } {
  const issues: Issue[] = [];
  let nodes = 0;
  let chars = 0;
  const placed = new Map<number, number>();
  for (const tree of trees) {
    const stack: { node: unknown; depth: number; path: (string | number)[] }[] = tree.nodes
      .map((node, i) => ({ node, depth: 1, path: [...tree.path, i] }))
      .reverse();
    while (stack.length > 0) {
      const { node, depth, path } = stack.pop() as (typeof stack)[number];
      nodes += 1;
      if (nodes > MAX_READING_NODES) {
        issues.push({ message: `more than ${MAX_READING_NODES} nodes`, path: tree.path });
        return { issues, placed };
      }
      if (depth > MAX_READING_DEPTH) {
        issues.push({ message: `the tree is deeper than ${MAX_READING_DEPTH} levels`, path });
        continue;
      }
      const problem = nodeProblem(node, blanks, images);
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
  return { issues, placed };
}

/** Instructions and body of a reading: the trees, then every blank placed exactly once. */
function readingTreeIssues(entry: {
  readonly instructions: readonly ReadingNode[];
  readonly body: readonly ReadingNode[];
  readonly blanks: readonly unknown[];
  readonly images: Readonly<Record<string, string>>;
}): Issue[] {
  const { issues, placed } = treeIssues(
    [
      { path: ['instructions'], nodes: entry.instructions },
      { path: ['body'], nodes: entry.body },
    ],
    entry.blanks.length,
    entry.images,
  );
  for (let n = 0; n < entry.blanks.length; n++) {
    if (placed.get(n) !== 1) issues.push({ message: `blank ${n} must appear exactly once`, path: ['blanks', n] });
  }
  return issues;
}

/** Pictures of an entry: base64 PNG, JPEG or GIF data URLs (ADR-018 §4). */
const imagesSchema = z.record(
  z.string().min(1).max(200),
  z
    .string()
    .regex(PICTURE_URL, 'must be a base64 PNG, JPEG or GIF data URL')
    .refine((url) => url.length * 0.75 <= MAX_PICTURE_BYTES * 1.01, 'picture over 2 MiB'),
);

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
    images: imagesSchema,
  })
  .superRefine((entry, ctx) => {
    for (const issue of readingTreeIssues(entry)) ctx.addIssue({ code: 'custom', ...issue });
  });
export type ReadingEntry = z.infer<typeof ReadingEntrySchema>;

// ---------- Grammar (ADR-020) ----------

export const GrammarCueSchema = z
  .strictObject({
    prompt: nodeList,
    options: z.array(nodeList).min(2).max(6),
    /** The indexes of the options marked correct: one or more (decisions.md 2026-12-20), ascending. */
    correct: z.array(z.number().int().nonnegative()).min(1).max(5),
  })
  .superRefine((cue, ctx) => {
    const issue = (message: string): void => ctx.addIssue({ code: 'custom', message, path: ['correct'] });
    if (cue.correct.some((n) => n >= cue.options.length)) issue('correct must name options of the cue');
    if (cue.correct.some((n, i) => i > 0 && n <= (cue.correct[i - 1] ?? -1)))
      issue('correct must list each option once, in ascending order');
    if (cue.correct.length >= cue.options.length) issue('a cue needs at least one wrong option');
  });

export const GrammarItemSchema = z
  .strictObject({
    id: z.string().regex(GRAMMAR_ID, 'must be "lesson:gr:<lesson>-<slug>"'),
    category: z.literal('lesson'),
    subtype: z.literal('grammar'),
    lesson: z.number().int().min(1).max(LESSON_MAX),
    order,
    title: nonEmpty,
    pointId: z.string().regex(POINT_ID, 'must be "l<lesson>-p<n>"').optional(),
    ref: z.string(),
    instruction: nodeList,
    cues: z.array(GrammarCueSchema).min(1).max(200),
    images: imagesSchema,
  })
  .superRefine((item, ctx) => {
    const trees = [
      { path: ['instruction'], nodes: item.instruction },
      ...item.cues.flatMap((cue, i) => [
        { path: ['cues', i, 'prompt'], nodes: cue.prompt },
        ...cue.options.map((option, j) => ({ path: ['cues', i, 'options', j], nodes: option })),
      ]),
    ];
    for (const issue of treeIssues(trees, 0, item.images).issues) ctx.addIssue({ code: 'custom', ...issue });
  });

export const GrammarPointSchema = z
  .strictObject({
    id: z.string().regex(POINT_ID, 'must be "l<lesson>-p<n>"'),
    lesson: z.number().int().min(1).max(LESSON_MAX),
    title: nonEmpty,
    ref: z.string(),
    body: nodeList,
  })
  .superRefine((point, ctx) => {
    for (const issue of treeIssues([{ path: ['body'], nodes: point.body }], 0, {}).issues)
      ctx.addIssue({ code: 'custom', ...issue });
  });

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
    schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    packId: z.string().regex(SHA256_HEX, 'must be 64 hex characters'),
    builtAt: z.iso.datetime(),
    sources: PackSourcesSchema,
    counts: z.record(z.string(), z.number().int().nonnegative()),
    kanji: z.array(KanjiItemSchema),
    lessons: z.array(z.discriminatedUnion('subtype', [LessonItemSchema, GrammarItemSchema])),
    readings: z.array(ReadingEntrySchema).optional(),
    grammarPoints: z.array(GrammarPointSchema).optional(),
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
      if (pack.schemaVersion >= 4 && k.alsoRead === undefined)
        issues.push({ message: 'alsoRead is required from schema version 4', path: ['kanji', i, 'alsoRead'] });
    });
    const points = new Set((pack.grammarPoints ?? []).map((p) => p.id));
    pack.lessons.forEach((l, i) => {
      checkId(l.id, ['lessons', i, 'id']);
      if (l.subtype !== 'grammar') issues.push(...lessonIssues(l, i));
      else if (pack.schemaVersion < 3)
        issues.push({ message: 'grammar items need schema version 3', path: ['lessons', i] });
      else if (l.pointId !== undefined && !points.has(l.pointId))
        issues.push({
          message: `grammar point "${l.pointId}" is not in grammarPoints`,
          path: ['lessons', i, 'pointId'],
        });
    });
    issues.push(...orderIssues('kanji', pack.kanji), ...orderIssues('lessons', pack.lessons));
    if (pack.schemaVersion >= 2 && pack.readings === undefined)
      issues.push({ message: 'readings are required from schema version 2', path: ['readings'] });
    if (pack.schemaVersion >= 3 && pack.grammarPoints === undefined)
      issues.push({ message: 'grammarPoints are required from schema version 3', path: ['grammarPoints'] });
    if (pack.schemaVersion < 3 && pack.grammarPoints !== undefined)
      issues.push({ message: 'grammarPoints need schema version 3', path: ['grammarPoints'] });
    (pack.grammarPoints ?? []).forEach((p, i) => {
      checkId(p.id, ['grammarPoints', i, 'id']);
    });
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
 * Stable JSON used for packId: JSON.stringify({ kanji, lessons, readings, grammarPoints }) (key order as built), each
 * of the last two only when present, so the ids of version 1 and 2 packs do not change.
 */
export function packIdInput(pack: {
  readonly kanji: readonly unknown[];
  readonly lessons: readonly unknown[];
  readonly readings?: readonly unknown[];
  readonly grammarPoints?: readonly unknown[];
}): string {
  const { kanji, lessons, readings, grammarPoints } = pack;
  if (readings === undefined) return JSON.stringify({ kanji, lessons });
  return grammarPoints === undefined
    ? JSON.stringify({ kanji, lessons, readings })
    : JSON.stringify({ kanji, lessons, readings, grammarPoints });
}
