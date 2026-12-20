/**
 * Content pack, schema v1 (docs/architecture.md §10.2, ADR-006, ADR-010).
 *
 * The single schema shared by the PC build (`tools/`) and the app's importer. Objects are strict: unknown fields are
 * rejected. Cross-item rules (unique ids, id/source agreement, gap-free order, furigana consistency) live in the pack's
 * `superRefine`.
 */
import { z } from 'zod';
import { KANJI_LESSON_MIN, LESSON_MAX, LESSON_MIN, type RubySegment } from '../domain/items';

export const PACK_FORMAT = 'flashcardo-content-pack';
export const PACK_SCHEMA_VERSION = 1;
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

export const PackSourcesSchema = z.strictObject({
  deck: z.strictObject({ file: nonEmpty, sha256: z.string().regex(SHA256_HEX), notes: z.number().int().nonnegative() }),
  gsr: z.strictObject({ commit: nonEmpty.nullable() }),
  kanjidic: z.strictObject({ sha256: z.string().regex(SHA256_HEX), created: nonEmpty.nullable() }),
});

type Issue = { readonly message: string; readonly path: (string | number)[] };

function orderIssues(name: 'kanji' | 'lessons', items: readonly { readonly order: number }[]): Issue[] {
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
    schemaVersion: z.literal(PACK_SCHEMA_VERSION),
    packId: z.string().regex(SHA256_HEX, 'must be 64 hex characters'),
    builtAt: z.iso.datetime(),
    sources: PackSourcesSchema,
    counts: z.record(z.string(), z.number().int().nonnegative()),
    kanji: z.array(KanjiItemSchema),
    lessons: z.array(LessonItemSchema),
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
    for (const issue of issues) ctx.addIssue({ code: 'custom', ...issue });
  });

export type ContentPack = z.infer<typeof ContentPackSchema>;
export type PackSources = z.infer<typeof PackSourcesSchema>;

/** Stable JSON used for packId: JSON.stringify({ kanji, lessons }) (key order as built). */
export function packIdInput(pack: {
  readonly kanji: readonly unknown[];
  readonly lessons: readonly unknown[];
}): string {
  return JSON.stringify({ kanji: pack.kanji, lessons: pack.lessons });
}
