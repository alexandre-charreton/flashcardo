import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { packIdInput, type PackSources } from '../../../../src/content/schema';
import {
  isWord,
  type GrammarItem,
  type GrammarPoint,
  type KanjiItem,
  type LessonItem,
  type WrittenSegment,
} from '../../../../src/domain/items';
import {
  assemblePack,
  extraItemId,
  parseFuriganaOverrides,
  readingCandidates,
  type AssembleInput,
} from '../../../../tools/lib/pack/assemble';
import type { DeckWord } from '../../../../tools/lib/pack/deck';
import { PackBuildError } from '../../../../tools/lib/pack/errors';
import type { ExtraWord } from '../../../../tools/lib/pack/extra';
import { parseKanjidic } from '../../../../tools/lib/pack/kanjidic';
import { makeKanjidicXml } from '../../../support/make-kanjidic';

// Synthetic data only (R24): common words, readings written for the test, invented glosses.
const kanjiItem = (kanji: string, lesson: number, order: number, on: string[], kun: string[]): KanjiItem => ({
  id: `kanji:${kanji}`,
  category: 'kanji',
  subtype: 'kanji',
  lesson,
  order,
  kanji,
  on,
  kun,
  meanings: [`syn ${kanji}`],
  alsoRead: [],
});
const KANJI: KanjiItem[] = [
  kanjiItem('学', 3, 0, ['がく'], ['まな']),
  kanjiItem('生', 3, 1, ['せい'], ['い']),
  kanjiItem('日', 4, 2, ['にち'], ['ひ']),
];
const KANJIDIC = parseKanjidic(
  makeKanjidicXml([
    { literal: '学', meanings: ['dic study'], on: ['ガク'], kun: ['まな.ぶ'] },
    { literal: '生', meanings: ['dic life'], on: ['セイ'], kun: ['う.まれる'] },
    { literal: '校', meanings: ['dic school'], on: ['コウ'] },
    { literal: '今', meanings: ['dic now'], on: ['コン'], kun: ['いま'] },
  ]),
);

const deck = (
  noteId: number,
  lesson: number,
  written: string,
  reading: string,
  extra: Partial<DeckWord> = {},
): DeckWord => ({
  noteId,
  lesson,
  audioIndex: null,
  subtype: 'vocab',
  written,
  reading,
  meanings: [`syn ${noteId}`],
  hints: [],
  ...extra,
});
const extra = (
  source: 'ue' | 'rw',
  lesson: number,
  written: string,
  reading: string,
  sourceIndex: number,
): ExtraWord => ({
  source,
  lesson,
  subtype: source === 'ue' ? 'expression' : 'vocab',
  written,
  reading,
  meanings: [`syn extra ${sourceIndex}`],
  hints: [],
  sourceIndex,
});

const EXAMPLE = {
  jp: [{ text: '学生', ruby: 'がくせい', mark: true as const }, { text: 'です' }],
  en: 'syn I am a student.',
};
// Deck list order inside lesson 3 is 104 before 103 on purpose: assembly must keep it.
const DECK: DeckWord[] = [
  deck(100, 0, '今日', 'きょう'),
  deck(101, 1, 'すし', 'すし'),
  deck(104, 3, '学校', 'がっこう'),
  deck(103, 3, '学生', 'がくせい', { example: EXAMPLE }),
  deck(105, 4, '学生', 'がくせい'),
  deck(106, 4, '食べる', 'たべる', { transitivity: 'tr', pos: 'ru-verb', hints: ['+ を'], subtype: 'vocab' }),
];
// Given with rw before ue in lesson 3: assembly puts Useful Expressions first.
const EXTRA: ExtraWord[] = [
  extra('rw', 3, '学ぶ', 'まなぶ', 7),
  extra('ue', 3, 'てすとです', 'てすとです', 2),
  extra('ue', 4, '日々', 'ひび', 5),
  extra('rw', 4, '生きた', 'いきる', 9),
];
const SOURCES: PackSources = {
  deck: { file: 'deck.apkg', sha256: 'a'.repeat(64), notes: 6 },
  gsr: { commit: null },
  kanjidic: { sha256: 'b'.repeat(64), created: '2026-01-01' },
};
const INPUT_COUNTS = {
  kanjiMeaningsFromOverride: 0,
  kanjiMeaningsFromFork: 2,
  kanjiMeaningsFromKanjidic: 1,
  extraSkippedAsDeckWord: 1,
  extraMergedDuplicates: 0,
};
const input = (over: Partial<AssembleInput> = {}): AssembleInput => ({
  deckWords: DECK,
  extraWords: EXTRA,
  kanji: KANJI,
  kanjidic: KANJIDIC,
  furiganaOverrides: new Map(),
  sources: SOURCES,
  builtAt: '2026-12-20T10:00:00.000Z',
  counts: INPUT_COUNTS,
  ...over,
});

function buildError(fn: () => unknown): PackBuildError {
  try {
    fn();
  } catch (e) {
    if (e instanceof PackBuildError) return e;
    throw e;
  }
  throw new Error('expected a PackBuildError');
}

const byWritten = (lessons: readonly (LessonItem | GrammarItem)[], written: string): LessonItem[] =>
  lessons.filter(isWord).filter((l) => l.written === written);

const grammar = (lesson: number, slug: string, pointId?: string): Omit<GrammarItem, 'order'> => ({
  id: `lesson:gr:${String(lesson)}-${slug}`,
  category: 'lesson',
  subtype: 'grammar',
  lesson,
  title: `Synthetic point ${slug}`,
  ...(pointId === undefined ? {} : { pointId }),
  ref: 'Genki I: p.1',
  instruction: ['Choose the right word.'],
  cues: [{ prompt: ['これは＿＿です。'], options: [['ほん'], ['はし']], correct: [0] }],
  images: {},
});
const POINT: GrammarPoint = { id: 'l3-p1', lesson: 3, title: 'XはYです', ref: 'Genki I: p.1', body: ['Synthetic.'] };
const READING = {
  id: 'reading:3-1',
  lesson: 3,
  order: 0,
  title: 'A synthetic reading',
  ref: 'Genki I: p.1',
  instructions: ['Read this.'],
  body: ['A synthetic passage.'],
  blanks: [],
  images: {},
};

describe('assemblePack', () => {
  const { pack, report } = assemblePack(input());
  type PackWord = Exclude<(typeof pack.lessons)[number], { subtype: 'grammar' }>;
  const words = pack.lessons.filter((l): l is PackWord => l.subtype !== 'grammar');

  it('R28: Lessons items follow lesson order and the deck list order inside a lesson', () => {
    expect(pack.lessons.map((l) => [l.order, l.lesson, l.id])).toEqual([
      [0, 0, 'lesson:deck:100'],
      [1, 1, 'lesson:deck:101'],
      [2, 3, 'lesson:deck:104'],
      [3, 3, 'lesson:deck:103'],
      [4, 3, 'lesson:ue:0c43fefdc3f2'],
      [5, 3, 'lesson:rw:eb606abfb4b8'],
      [6, 4, 'lesson:deck:105'],
      [7, 4, 'lesson:deck:106'],
      [8, 4, extraItemId('ue', '日々', 'ひび')],
      [9, 4, extraItemId('rw', '生きた', 'いきる')],
    ]);
  });

  it('R29: within a lesson the deck words come first, then Useful Expressions, then reading-passage words', () => {
    expect(words.filter((l) => l.lesson === 3).map((l) => [l.source, l.subtype])).toEqual([
      ['deck', 'vocab'],
      ['deck', 'vocab'],
      ['ue', 'expression'],
      ['rw', 'vocab'],
    ]);
  });

  it('R32: a word listed in two lessons gives two items', () => {
    expect(byWritten(pack.lessons, '学生').map((l) => [l.id, l.lesson])).toEqual([
      ['lesson:deck:103', 3],
      ['lesson:deck:105', 4],
    ]);
  });

  it('R37: each Lessons item lists the kanji of its written form', () => {
    expect(byWritten(pack.lessons, '学校')[0]?.kanji).toEqual(['学', '校']);
    expect(byWritten(pack.lessons, '日々')[0]?.kanji).toEqual(['日']);
    expect(byWritten(pack.lessons, 'すし')[0]?.kanji).toEqual([]);
  });

  it('R37: the report counts the words whose kanji are all Kanjis items', () => {
    expect(report.counts).toMatchObject({
      wordsWithKanji: 8,
      wordsWithOnlyGenkiKanji: 5,
      deckWordsWithKanji: 5,
      deckWordsWithOnlyGenkiKanji: 2,
    });
  });

  it('R36: each Lessons item carries furigana segments that spell its written form', () => {
    for (const l of words) expect(l.furigana.map((s) => s.text).join('')).toBe(l.written);
    expect(byWritten(pack.lessons, '学校')[0]?.furigana).toEqual([
      { text: '学', reading: 'がっ', kanji: ['学'] },
      { text: '校', reading: 'こう', kanji: ['校'] },
    ]);
    expect(byWritten(pack.lessons, 'すし')[0]?.furigana).toEqual([{ text: 'すし', kanji: [] }]);
    const wholeWord = byWritten(pack.lessons, '生きた')[0];
    expect(wholeWord?.furigana).toEqual([{ text: '生きた', reading: 'いきる', kanji: ['生'] }]);
    expect(report.wholeWordFurigana).toEqual([wholeWord?.id]);
    expect(report.counts).toMatchObject({ furiganaPerKanji: 6, furiganaPerRun: 1, furiganaWholeWord: 1 });
  });

  it('R36: a furigana override replaces the computed segments', () => {
    const override: WrittenSegment[] = [{ text: '学生', reading: 'がくせい', kanji: ['学', '生'] }];
    const { pack: p, report: r } = assemblePack(input({ furiganaOverrides: new Map([['学生|がくせい', override]]) }));
    expect(byWritten(p.lessons, '学生').map((l) => l.furigana)).toEqual([override, override]);
    expect(r.counts).toMatchObject({ furiganaFromOverride: 2, furiganaPerKanji: 4 });
    // An override that matches no word is reported, by count only.
    const unused = assemblePack(
      input({ furiganaOverrides: new Map([['無|む', [{ text: '無', reading: 'む', kanji: ['無'] }]]]) }),
    );
    expect(unused.report.warnings).toEqual(['1 furigana override(s) match no Lessons word']);
  });

  it('R36: candidates for splitting come from Genki readings first, then KANJIDIC2', () => {
    const c = readingCandidates(KANJI, KANJIDIC);
    expect(c.get('学')).toEqual(['がく', 'まな']);
    expect(c.get('生')).toEqual(['せい', 'い', 'う']);
    expect(c.get('校')).toEqual(['こう']);
    expect(c.get('今')).toEqual(['こん', 'いま']);
    expect(c.has('食')).toBe(false);
  });

  it('R49: deck examples are kept and extra words have none', () => {
    expect(words.find((l) => l.id === 'lesson:deck:103')?.example).toEqual(EXAMPLE);
    for (const l of words.filter((x) => x.source !== 'deck')) expect('example' in l).toBe(false);
    expect('example' in (pack.lessons.find((l) => l.id === 'lesson:deck:105') ?? {})).toBe(false);
    expect(pack.lessons.find((l) => l.id === 'lesson:deck:106')).toMatchObject({
      transitivity: 'tr',
      pos: 'ru-verb',
      hints: ['+ を'],
    });
    expect(report.counts).toMatchObject({
      deckWordsWithExample: 1,
      transitivityTr: 1,
      transitivityIntr: 0,
      wordsWithHints: 1,
    });
  });

  it('R24: the pack id does not depend on the build time', () => {
    const later = assemblePack(input({ builtAt: '2027-01-01T00:00:00.000Z' })).pack;
    expect(later.builtAt).toBe('2027-01-01T00:00:00.000Z');
    expect(later.packId).toBe(pack.packId);
    expect(pack.packId).toBe(createHash('sha256').update(packIdInput(pack)).digest('hex'));
    expect(pack).toMatchObject({ format: 'flashcardo-content-pack', schemaVersion: 1, sources: SOURCES, kanji: KANJI });
    expect(report.counts).toMatchObject({
      ...INPUT_COUNTS,
      kanji: 3,
      lessonItems: 10,
      deckWords: 6,
      usefulExpressions: 2,
    });
    expect(report.perLesson).toEqual([
      { lesson: 0, deck: 1, ue: 0, rw: 0, kanji: 0 },
      { lesson: 1, deck: 1, ue: 0, rw: 0, kanji: 0 },
      { lesson: 3, deck: 2, ue: 1, rw: 1, kanji: 2 },
      { lesson: 4, deck: 2, ue: 1, rw: 1, kanji: 1 },
    ]);
  });

  it('R24: an invalid assembled pack fails the build instead of being written', () => {
    const misspelt = buildError(() =>
      assemblePack(input({ furiganaOverrides: new Map([['すし|すし', [{ text: 'す', kanji: [] }]]]) })),
    );
    expect(misspelt.message).toMatch(/furigana segments must spell the written form exactly/);
    const spaces = buildError(() =>
      assemblePack(input({ deckWords: [deck(1, 1, 'すし', 'すし', { meanings: [' syn x '] })] })),
    );
    expect(spaces.message).toMatch(/must not start or end with spaces/);
    const missing = buildError(() => assemblePack(input({ counts: {} })));
    expect(missing.message).toMatch(/missing count "kanjiMeaningsFromOverride"/);
  });

  it('R30: grammar items come after all words of their lesson and the order has no gap', () => {
    const built = assemblePack(
      input({
        readings: [READING],
        grammar: [grammar(3, 'grammar-1', 'l3-p1'), grammar(3, 'grammar-2'), grammar(4, 'grammar-1')],
        grammarPoints: [POINT],
      }),
    ).pack;
    expect(built.schemaVersion).toBe(4);
    expect(built.grammarPoints).toEqual([POINT]);
    expect(built.lessons.map((l) => [l.order, l.lesson, l.subtype])).toEqual([
      [0, 0, 'vocab'],
      [1, 1, 'vocab'],
      [2, 3, 'vocab'],
      [3, 3, 'vocab'],
      [4, 3, 'expression'],
      [5, 3, 'vocab'],
      [6, 3, 'grammar'],
      [7, 3, 'grammar'],
      [8, 4, 'vocab'],
      [9, 4, 'vocab'],
      [10, 4, 'expression'],
      [11, 4, 'vocab'],
      [12, 4, 'grammar'],
    ]);
    expect(built.lessons.filter((l) => l.subtype === 'grammar').map((l) => l.id)).toEqual([
      'lesson:gr:3-grammar-1',
      'lesson:gr:3-grammar-2',
      'lesson:gr:4-grammar-1',
    ]);
    expect(built.packId).toBe(createHash('sha256').update(packIdInput(built)).digest('hex'));
    expect(built.packId).not.toBe(assemblePack(input({ readings: [READING] })).pack.packId);
  });

  it('R24: a pack with readings and no grammar is version 2, one with neither is version 1', () => {
    expect(assemblePack(input({ readings: [READING] })).pack.schemaVersion).toBe(2);
    expect(pack.schemaVersion).toBe(1);
    expect(pack.grammarPoints).toBeUndefined();
  });

  it('R29: extra item ids are stable hashes of the written form and reading', () => {
    expect(extraItemId('ue', 'てすとです', 'てすとです')).toBe('lesson:ue:0c43fefdc3f2');
    expect(extraItemId('rw', '学ぶ', 'まなぶ')).toBe('lesson:rw:eb606abfb4b8');
    expect(extraItemId('rw', '学ぶ', 'まなぶ')).toBe(extraItemId('rw', '学ぶ', 'まなぶ'));
    expect(extraItemId('rw', '学ぶ', 'まなび')).not.toBe(extraItemId('rw', '学ぶ', 'まなぶ'));
  });
});

describe('parseFuriganaOverrides', () => {
  it('R36: malformed furigana override files are rejected with a clear message', () => {
    const ok = parseFuriganaOverrides(
      '{ "今日|きょう": [{ "text": "今日", "reading": "きょう", "kanji": ["今", "日"] }] }',
    );
    expect([...ok]).toEqual([['今日|きょう', [{ text: '今日', reading: 'きょう', kanji: ['今', '日'] }]]]);
    const cases: [string, RegExp][] = [
      ['{', /not valid JSON/],
      ['[]', /must be a JSON object/],
      ['{ "今日": [] }', /key "今日" must be "<written>\|<reading>"/],
      ['{ "今日|きょう": [{ "text": "今" }] }', /override for "今日\|きょう" is not a list of segments/],
      ['{ "今日|きょう": [{ "text": "今", "reading": "きょう", "kanji": ["今"] }] }', /must spell "今日" exactly/],
    ];
    for (const [text, message] of cases) {
      const error = buildError(() => parseFuriganaOverrides(text));
      expect(error.message).toMatch(message);
      expect(error.ref).toBe('overrides/furigana.json');
    }
  });
});
