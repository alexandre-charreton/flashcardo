import { describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import type { GrammarItem, KanjiItem, LessonItem } from '../../../src/domain/items';
import {
  ContentPackSchema,
  HIRAGANA_READING,
  KanjiItemSchema,
  GrammarItemSchema,
  LessonItemSchema,
  packIdInput,
  RubySegmentSchema,
  type ContentPack,
} from '../../../src/content/schema';
import { makeSyntheticPack } from '../../support/make-pack';

type Kanji = ContentPack['kanji'][number];
type Lesson = Exclude<ContentPack['lessons'][number], { subtype: 'grammar' }>;
const wordOf = (item: ContentPack['lessons'][number]): item is Lesson => item.subtype !== 'grammar';

const pack = makeSyntheticPack();
const kanji0 = pack.kanji[0] as Kanji;
const deckWord = pack.lessons.filter(wordOf).find((l) => l.example !== undefined) as Lesson;

/** Messages of all issues found in a pack, as `path: message`. */
function problems(value: unknown): string[] {
  const result = ContentPackSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
}

function withKanji(patch: Partial<Kanji>, index = 0): ContentPack {
  const p = makeSyntheticPack();
  p.kanji[index] = { ...(p.kanji[index] as Kanji), ...patch };
  return p;
}

function withLesson(patch: Partial<Lesson>, index = 0): ContentPack {
  const p = makeSyntheticPack();
  p.lessons[index] = { ...(p.lessons[index] as Lesson), ...patch };
  return p;
}

describe('content-pack schema', () => {
  it('R24: the synthetic pack satisfies the content-pack schema', () => {
    expect(problems(pack)).toEqual([]);
    // Compile-time: what the schema parses fits the domain item types.
    expectTypeOf<z.infer<typeof KanjiItemSchema>>().toExtend<KanjiItem>();
    expectTypeOf<z.infer<typeof LessonItemSchema>>().toExtend<LessonItem>();
    expectTypeOf<z.infer<typeof GrammarItemSchema>>().toExtend<GrammarItem>();
    expect(pack.counts).toEqual({ kanji: 3, lessonItems: 8, readings: 2, grammarItems: 2, grammarPoints: 1 });
    expect(pack.packId).toMatch(/^[0-9a-f]{64}$/);
    expect(makeSyntheticPack().packId).toBe(pack.packId);
    expect(packIdInput(pack)).toBe(
      JSON.stringify({
        kanji: pack.kanji,
        lessons: pack.lessons,
        readings: pack.readings,
        grammarPoints: pack.grammarPoints,
      }),
    );
    // The fixture covers every kind of Lessons item the importer must handle.
    const ls = pack.lessons.filter(wordOf);
    expect(ls.some((l) => l.source === 'deck' && l.kanji.length > 1 && l.furigana.length === l.kanji.length)).toBe(
      true,
    );
    expect(ls.some((l) => l.source === 'deck' && l.kanji.length === 0 && l.subtype === 'vocab')).toBe(true);
    expect(ls.some((l) => l.source === 'deck' && l.subtype === 'expression' && l.hints.length > 0)).toBe(true);
    expect(ls.some((l) => l.transitivity === 'intr')).toBe(true);
    expect(ls.some((l) => l.source === 'ue' && l.subtype === 'expression')).toBe(true);
    expect(ls.some((l) => l.source === 'rw' && l.subtype === 'vocab')).toBe(true);
    expect(new Set(ls.map((l) => l.lesson))).toEqual(new Set([1, 2, 3, 4]));
  });

  it('R26: a kanji item needs one character, a lesson 3–23 and 1 to 3 meanings', () => {
    expect(KanjiItemSchema.safeParse(kanji0).success).toBe(true);
    expect(KanjiItemSchema.safeParse({ ...kanji0, lesson: 23 }).success).toBe(true);
    expect(KanjiItemSchema.safeParse({ ...kanji0, meanings: ['a', 'b', 'c'] }).success).toBe(true);

    expect(KanjiItemSchema.safeParse({ ...kanji0, kanji: '山川' }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, kanji: '' }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, lesson: 2 }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, lesson: 24 }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, lesson: 3.5 }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, meanings: [] }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, meanings: ['a', 'b', 'c', 'd'] }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, meanings: [''] }).success).toBe(false);
    expect(KanjiItemSchema.safeParse({ ...kanji0, meanings: [' mountain'] }).success).toBe(false);
    // A kanji outside the Basic Multilingual Plane is still one character.
    const p = withKanji({ id: 'kanji:\u{20B9F}', kanji: '\u{20B9F}' });
    expect(problems(p)).toEqual([]);
    // The id must name the item's own kanji.
    expect(problems(withKanji({ id: 'kanji:川' }))).toContain('kanji.0.id: id must be "kanji:山"');
  });

  it("R27: kanji readings must be hiragana (katakana on'yomi are rejected)", () => {
    expect(HIRAGANA_READING.test('さん')).toBe(true);
    expect(HIRAGANA_READING.test('らーめん')).toBe(true);
    expect(KanjiItemSchema.safeParse({ ...kanji0, on: [], kun: [] }).success).toBe(true);
    expect(problems(withKanji({ on: ['サン'] }))).toEqual(['kanji.0.on.0: readings must be hiragana']);
    expect(problems(withKanji({ kun: ['や.ま'] }))).toEqual(['kanji.0.kun.0: readings must be hiragana']);
    expect(problems(withKanji({ kun: [''] }))).toEqual(['kanji.0.kun.0: readings must be hiragana']);
    expect(problems(withKanji({ on: ['san'] }))).toEqual(['kanji.0.on.0: readings must be hiragana']);
  });

  it('R28: a Lessons item needs a lesson 0–23 and at least one meaning', () => {
    expect(problems(withLesson({ lesson: 0 }))).toEqual([]);
    expect(problems(withLesson({ lesson: 23 }, 5))).toEqual([]);
    expect(problems(withLesson({ lesson: -1 }))).toHaveLength(1);
    expect(problems(withLesson({ lesson: 24 }))).toHaveLength(1);
    expect(problems(withLesson({ meanings: [] }))).toHaveLength(1);
    expect(problems(withLesson({ meanings: [''] }))).toHaveLength(1);
    expect(problems(withLesson({ written: '' }))[0]).toMatch(/^lessons\.0\.written: /);
    expect(problems(withLesson({ reading: '' }))[0]).toMatch(/^lessons\.0\.reading: /);
    // A word marked as grammar is read as a grammar item and refused.
    expect(problems(withLesson({ subtype: 'grammar' as Lesson['subtype'] })).length).toBeGreaterThan(0);
    expect(problems(withLesson({ transitivity: 'both' as Lesson['transitivity'] }))).toHaveLength(1);
    expect(problems(withLesson({ id: 'lesson:L1:りんご' }))).toEqual(['lessons.0.id: must be a Lessons item id']);
  });

  it('R36: furigana segments must spell the written form exactly', () => {
    const i = pack.lessons.indexOf(deckWord);
    expect(problems(withLesson({ furigana: [{ text: '山', reading: 'やま', kanji: ['山'] }] }, i))).toEqual([
      `lessons.${i}.furigana: furigana segments must spell the written form exactly`,
    ]);
    expect(problems(withLesson({ furigana: [] }, 0))).toEqual([
      'lessons.0.furigana: furigana segments must spell the written form exactly',
    ]);
    // One whole-word segment is fine (R36's "cannot be split").
    expect(problems(withLesson({ furigana: [{ text: '山川', reading: 'やまかわ', kanji: ['山', '川'] }] }, i))).toEqual(
      [],
    );
  });

  it('R36: a segment has a reading exactly when it covers kanji', () => {
    const i = pack.lessons.indexOf(deckWord);
    const noReading = [
      { text: '山', kanji: ['山'] },
      { text: '川', reading: 'かわ', kanji: ['川'] },
    ];
    expect(problems(withLesson({ furigana: noReading }, i))).toEqual([
      `lessons.${i}.furigana.0: a segment has a reading exactly when it covers kanji`,
    ]);
    expect(problems(withLesson({ furigana: [{ text: 'りんご', reading: 'りんご', kanji: [] }] }, 0))).toEqual([
      'lessons.0.furigana.0: a segment has a reading exactly when it covers kanji',
    ]);
  });

  it('R24: duplicate ids are rejected', () => {
    const p = makeSyntheticPack();
    p.lessons[1] = { ...(p.lessons[1] as Lesson), id: (p.lessons[0] as Lesson).id };
    expect(problems(p)).toEqual(['lessons.1.id: duplicate id "lesson:deck:1000"']);
    expect(problems(withKanji({ ...kanji0, order: 1 }, 1))).toEqual(['kanji.1.id: duplicate id "kanji:山"']);
  });

  it('R24: order values with a gap are rejected', () => {
    expect(problems(withKanji({ order: 3 }, 2))).toEqual(['kanji: order must run from 0 to 2 without gaps']);
    expect(problems(withLesson({ order: 1 }, 0))).toEqual(['lessons: order must run from 0 to 7 without gaps']);
    // Items in another array order are fine as long as the values are 0..n−1.
    const p = makeSyntheticPack();
    p.kanji.reverse();
    expect(problems(p)).toEqual([]);
  });

  it('R24: an id prefix that does not match the item source is rejected', () => {
    const ue = pack.lessons.findIndex((l) => wordOf(l) && l.source === 'ue');
    const rw = pack.lessons.findIndex((l) => wordOf(l) && l.source === 'rw');
    const ueId = (pack.lessons[ue] as Lesson).id;
    expect(problems(withLesson({ source: 'rw' }, ue))).toEqual([`lessons.${ue}.id: id must start with "lesson:rw:"`]);
    expect(problems(withLesson({ source: 'deck' }, rw))).toEqual([
      `lessons.${rw}.id: id must start with "lesson:deck:"`,
    ]);
    expect(problems(withLesson({ source: 'ue' }, 0))).toEqual(['lessons.0.id: id must start with "lesson:ue:"']);
    expect(problems(withLesson({ id: ueId.slice(0, -1) + 'X' }, ue))).toEqual([
      `lessons.${ue}.id: must be a Lessons item id`,
    ]);
  });

  it('R24: unknown fields are rejected', () => {
    expect(problems({ ...pack, extra: 1 })[0]).toMatch(/^: Unrecognized key/);
    expect(problems({ ...pack, kanji: [{ ...kanji0, strokes: 3 }, ...pack.kanji.slice(1)] })[0]).toMatch(
      /^kanji\.0: Unrecognized key/,
    );
    const lessons = [{ ...pack.lessons[0], audio: 'x.mp3' }, ...pack.lessons.slice(1)];
    expect(problems({ ...pack, lessons })[0]).toMatch(/^lessons\.0: Unrecognized key/);
    expect(problems({ ...pack, sources: { ...pack.sources, gsr: { commit: null, branch: 'x' } } })[0]).toMatch(
      /^sources\.gsr: Unrecognized key/,
    );
    expect(LessonItemSchema.safeParse({ ...deckWord, example: { ...deckWord.example, audio: 'x' } }).success).toBe(
      false,
    );
    expect(RubySegmentSchema.safeParse({ text: '山', color: 'red' }).success).toBe(false);
  });

  it('R49: an example sentence keeps ruby and the marked target word', () => {
    const parsed = LessonItemSchema.parse(deckWord);
    expect(parsed.example).toEqual({
      jp: [{ text: 'きれいな' }, { text: '山川', ruby: 'やまかわ', mark: true }, { text: 'ですね。' }],
      en: 'Lovely hills and streams, right?',
    });
    expect(RubySegmentSchema.safeParse({ text: '山', mark: false }).success).toBe(false);
    expect(RubySegmentSchema.safeParse({ text: '山', ruby: '' }).success).toBe(false);
    expect(RubySegmentSchema.safeParse({ text: '' }).success).toBe(false);
  });
});
