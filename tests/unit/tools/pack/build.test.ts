import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ContentPackSchema } from '../../../../src/content/schema';
import { REPORT_COUNT_KEYS } from '../../../../tools/lib/pack/assemble';
import { buildContentPack, gitHead, type BuildPaths } from '../../../../tools/lib/pack/build';
import { PackBuildError } from '../../../../tools/lib/pack/errors';
import { writeApkg, type SyntheticNote } from '../../../support/make-apkg';
import { writeGsrTree, type SyntheticGsr } from '../../../support/make-gsr';
import { writeKanjidicGz } from '../../../support/make-kanjidic';

// Synthetic sources only (R24): common words, invented glosses, readings written for the test.
const note = (
  id: number,
  lesson: number,
  japanese: string,
  ukanji: string,
  extra: Record<string, string> = {},
): SyntheticNote => ({
  id,
  tags: [`genki-L0${lesson}`],
  fields: { English: `syn gloss ${id}`, Japanese: japanese, UKanji: ukanji, Part: 'noun', ...extra },
});
const NOTES: SyntheticNote[] = [
  note(1, 1, 'すし', ''),
  note(2, 2, 'これ', ''),
  note(3, 3, 'がくせい', '学生', {
    JpSentence: '<ruby>学生<rt>がくせい</rt></ruby>です。',
    EnSentence: 'syn I am a student.',
  }),
  note(4, 3, 'がっこう', '学校'),
  note(5, 3, 'いきる', '生きる'),
  note(6, 4, 'にほん', '日本'),
  note(7, 4, 'がくせい', '学生'),
  note(8, 4, 'ほん', '本'),
];

const GSR: SyntheticGsr = {
  kanjiPages: [
    { lesson: 3, quizlet: { 学: 'がく|まな', 生: 'せい|い' } },
    { lesson: 3, quizlet: { 学: 'syn study', 生: 'sens inventé; vie' }, kind: 'meanings' },
    { lesson: 4, quizlet: { 日: 'にち|ひ', 本: 'ほん|もと' } },
    { lesson: 4, quizlet: { 日: 'syn day', 本: '' }, kind: 'meanings' },
  ],
  jisho: [
    { ja: 'てすとです', en: 'syn this is a test', l: '会L3(e)' },
    { ja: '本だな|ほんだな', en: 'syn shelf', l: '読L4-I' },
    { ja: '学生|がくせい', en: 'syn deck duplicate', l: '読L3-II' },
    { ja: '学|がく', en: 'syn kanji table word', l: '読L3-漢字表' },
    { ja: '生|せい', en: 'syn workbook word', l: 'ワークブック読L3' },
  ],
  readingPages: [
    {
      lesson: 3,
      slug: 'literacy-9',
      title: 'A synthetic reading',
      keywords: 'Synthetic I, page 5, problem I',
      info: 'Read and answer.',
      quizlet:
        '<div class="text-passage">がくせいです。</div>{!IMG|syn.png|a picture}' +
        '<div class="problem">{がくせい|学生|answer}</div><div class="problem">{b}</div>',
    },
  ],
  pictures: { 'syn.png': Buffer.from('89504e47', 'hex') },
};

/** Synthetic grammar pages (ADR-020): lesson 3 has two, lesson 4 one, and one typed-only page is left out. */
const multiPage = (lesson: number, slug: string, info: string, cues: { question: string; answers: string[] }[]) => ({
  lesson,
  slug,
  title: `Exercice: Synthetic ${slug}`,
  keywords: 'Synthetic I, page 7',
  type: ['multi', 'fill'],
  info: [info, 'Type it.'],
  quizlet: [cues, '{x}'],
});
const GRAMMAR_GSR: SyntheticGsr = {
  ...GSR,
  grammarPages: [
    multiPage(3, 'grammar-10', 'Second page.', [{ question: 'に', answers: ['Aにです', 'にます'] }]),
    multiPage(3, 'grammar-2', 'See {!GRI|here|l3-p1}.', [
      { question: '{!IMG|syn.png|x} ねこ', answers: ['Aねこです', 'Aねこでございます', 'いぬです'] },
    ]),
    multiPage(4, 'grammar-1', 'See {!GRI|there|l4-p2}.', [{ question: 'ほん', answers: ['ほんだ', 'Aほんです'] }]),
    { lesson: 4, slug: 'grammar-2', title: 'Exercice: typed', keywords: '', type: 'fill', info: 'x', quizlet: '{x}' },
  ],
  grammarIndex: [
    { id: 'l3-p1', number: 1, title: 'Synthetic point one', ref: 'Synthetic I: p.1', body: '<p>One.</p>' },
    { id: 'l3-p9', number: 9, title: 'Never linked', ref: 'Synthetic I: p.9', body: '<p>Nine.</p>' },
    { id: 'l4-p2', number: 2, title: 'Synthetic point two', ref: 'Synthetic I: p.2', body: '<p>Two.</p>' },
  ],
};

let dir: string;
let paths: BuildPaths;
let grammarPaths: BuildPaths;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'flashcardo-build-'));
  const deck = await writeApkg(dir, 'deck', { kind: 'anki21', notes: NOTES });
  const gsrRoot = writeGsrTree(join(dir, 'gsr'), GSR);
  const kanjidicDir = join(dir, 'kanjidic');
  mkdirSync(kanjidicDir);
  const kanjidicGz = writeKanjidicGz(kanjidicDir, [
    { literal: '本', meanings: ['dic book'], on: ['ホン'], kun: ['もと'] },
    { literal: '校', meanings: ['dic school'], on: ['コウ'] },
  ]);
  paths = { deck, gsrRoot, kanjidicGz, overridesDir: join(dir, 'overrides') };
  grammarPaths = { ...paths, gsrRoot: writeGsrTree(join(dir, 'gsr-grammar'), GRAMMAR_GSR) };
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

function buildError(promise: Promise<unknown>): Promise<PackBuildError> {
  return promise.then(
    () => {
      throw new Error('expected a PackBuildError');
    },
    (e: unknown) => {
      if (e instanceof PackBuildError) return e;
      throw e;
    },
  );
}

const T1 = '2026-12-20T10:00:00.000Z';
const T2 = '2026-12-21T11:30:00.000Z';

describe('buildContentPack', () => {
  it("R38: the build adds the fork's readings with their pictures, as a version 2 pack", async () => {
    const { pack, reportMarkdown } = await buildContentPack(paths, { builtAt: T1, expectedReadingCount: 1 });
    expect(pack.schemaVersion).toBe(2);
    expect(pack.counts.readings).toBe(1);
    const [reading] = pack.readings ?? [];
    expect(reading).toMatchObject({
      id: 'reading:3-literacy-9',
      title: 'A synthetic reading',
      ref: 'page 5, problem I',
    });
    expect(reading?.blanks.map((b) => b.kind)).toEqual(['auto', 'auto']);
    expect(Object.keys(reading?.images ?? {})).toEqual(['syn.png']);
    // The report names readings by id and counts only: no reading text (R24).
    expect(reportMarkdown).toContain('| reading:3-literacy-9 | 3 | 2 | 0 | 0 | 1 | 0 |');
    expect(reportMarkdown).not.toContain('がくせい');
    const wrong = await buildError(buildContentPack(paths, { builtAt: T1, expectedReadingCount: 30 }));
    expect(wrong.message).toBe('expected 30 readings, found 1');
  });

  it('R29, R30: grammar items come after the words of their lesson, in page order, with the points they link', async () => {
    const { pack, reportMarkdown } = await buildContentPack(grammarPaths, { builtAt: T1, expectedGrammarCount: 3 });
    expect(pack.schemaVersion).toBe(4);
    expect(ContentPackSchema.safeParse(pack).success).toBe(true);
    expect(pack.lessons.map((l) => `${String(l.lesson)} ${l.subtype === 'grammar' ? l.id : 'word'}`)).toEqual([
      '1 word',
      '2 word',
      '3 word',
      '3 word',
      '3 word',
      '3 word',
      '3 lesson:gr:3-grammar-2',
      '3 lesson:gr:3-grammar-10',
      '4 word',
      '4 word',
      '4 word',
      '4 word',
      '4 lesson:gr:4-grammar-1',
    ]);
    expect(pack.lessons.map((l) => l.order)).toEqual(pack.lessons.map((_, n) => n));
    // Only the linked sections are stored, in the order the items link them.
    expect(pack.grammarPoints?.map((p) => [p.id, p.lesson, p.title])).toEqual([
      ['l3-p1', 3, 'Synthetic point one'],
      ['l4-p2', 4, 'Synthetic point two'],
    ]);
    expect(pack.counts).toMatchObject({ grammarItems: 3, grammarPoints: 2, grammarCues: 3, grammarLeftOut: 1 });
    expect(reportMarkdown).toContain('## Grammar (3 items, 2 points)');
    expect(reportMarkdown).toMatch(/Left out \(no multiple-choice variant\)\n\n- L4 grammar-2/);
    expect(reportMarkdown).not.toContain('ねこ');
    const wrong = await buildError(buildContentPack(grammarPaths, { builtAt: T1, expectedGrammarCount: 214 }));
    expect(wrong.message).toBe('expected 214 grammar items, found 3');
    const cues = await buildError(buildContentPack(grammarPaths, { builtAt: T1, expectedGrammarCues: 2222 }));
    expect(cues.message).toBe('expected 2222 grammar cues, found 3');
  });

  it('R24: grammar pages without the grammar index fail the build', async () => {
    const root = writeGsrTree(join(dir, 'gsr-no-index'), { ...GRAMMAR_GSR, grammarIndex: undefined });
    const error = await buildError(buildContentPack({ ...paths, gsrRoot: root }, { builtAt: T1 }));
    expect(error.message).toMatch(/grammar index/);
  });

  it('R24: a pack is built from synthetic sources and passes the schema', async () => {
    const { pack } = await buildContentPack(paths, { builtAt: T1, expectedKanjiCount: 4 });
    expect(ContentPackSchema.safeParse(pack).success).toBe(true);
    expect(pack.kanji.map((k) => k.kanji)).toEqual(['学', '生', '日', '本']);
    expect(pack.counts).toMatchObject({
      kanji: 4,
      deckWords: 8,
      usefulExpressions: 1,
      readingWords: 1,
      extraSkippedAsDeckWord: 1,
      lessonItems: 10,
      deckWordsWithExample: 1,
    });
    for (const key of REPORT_COUNT_KEYS) expect(pack.counts[key]).toBeTypeOf('number');
    expect(pack.sources).toEqual({
      deck: {
        file: 'deck.apkg',
        sha256: createHash('sha256').update(readFileSync(paths.deck)).digest('hex'),
        notes: 8,
      },
      gsr: { commit: null },
      kanjidic: {
        sha256: createHash('sha256').update(readFileSync(paths.kanjidicGz)).digest('hex'),
        created: '2026-01-01',
      },
    });
    // gitHead gives the commit of a git checkout, and null outside one.
    expect(gitHead(fileURLToPath(new URL('../../../..', import.meta.url)))).toMatch(/^[0-9a-f]{40}$/);
    expect(gitHead(dir)).toBeNull();
  });

  it('R24: a GSR folder that is not its own git checkout records no commit, even inside another repository', () => {
    const outer = join(dir, 'outer');
    const inner = join(outer, 'content-src', 'gsr');
    mkdirSync(inner, { recursive: true });
    execFileSync('git', ['init', '-q', outer]);
    execFileSync('git', [
      '-C',
      outer,
      '-c',
      'user.name=t',
      '-c',
      'user.email=t@example.invalid',
      'commit',
      '-q',
      '--allow-empty',
      '-m',
      'x',
    ]);
    expect(gitHead(outer)).toMatch(/^[0-9a-f]{40}$/);
    expect(gitHead(inner)).toBeNull();
  });

  it('R24: two builds of the same sources are identical except for the build time', async () => {
    const a = await buildContentPack(paths, { builtAt: T1 });
    const b = await buildContentPack(paths, { builtAt: T2 });
    expect(b.pack.builtAt).toBe(T2);
    expect(JSON.stringify({ ...b.pack, builtAt: T1 })).toBe(JSON.stringify(a.pack));
    expect(b.reportMarkdown.replace(T2, T1)).toBe(a.reportMarkdown);
  });

  it('R26: the build fails when the number of kanji is not the expected one', async () => {
    const error = await buildError(buildContentPack(paths, { builtAt: T1, expectedKanjiCount: 317 }));
    expect(error.message).toBe('expected 317 kanji, found 4');
    expect(error.ref).toBe('kanji curriculum');
  });

  it('R26: missing override files are treated as empty', async () => {
    const none = await buildContentPack(paths, { builtAt: T1 });
    expect(none.pack.counts).toMatchObject({ kanjiMeaningsFromOverride: 0, furiganaFromOverride: 0 });
    // Present files are used: the contrast shows the missing ones were read as empty, not ignored.
    const overridesDir = join(dir, 'overrides-present');
    mkdirSync(overridesDir);
    writeFileSync(join(overridesDir, 'kanji-meanings.json'), '{ "学": ["over study"] }');
    writeFileSync(
      join(overridesDir, 'furigana.json'),
      '{ "学校|がっこう": [{ "text": "学校", "reading": "がっこう", "kanji": ["学", "校"] }] }',
    );
    const some = await buildContentPack({ ...paths, overridesDir }, { builtAt: T1 });
    expect(some.pack.counts).toMatchObject({ kanjiMeaningsFromOverride: 1, furiganaFromOverride: 1 });
    expect(some.pack.kanji[0]?.meanings).toEqual(['over study']);
  });

  it('R26: the build report counts kanji meanings from overrides, the fork and KANJIDIC2', async () => {
    const { pack, report, reportMarkdown } = await buildContentPack(paths, { builtAt: T1 });
    expect(report.counts).toMatchObject({
      kanjiMeaningsFromOverride: 0,
      kanjiMeaningsFromFork: 3,
      kanjiMeaningsFromKanjidic: 1,
      kanjiWithoutReadings: 0,
    });
    expect(pack.kanji.find((k) => k.kanji === '生')?.meanings).toEqual(['sens inventé', 'vie']);
    expect(pack.kanji.find((k) => k.kanji === '本')?.meanings).toEqual(['dic book']);
    expect(reportMarkdown).toContain('| kanjiMeaningsFromFork | 3 |');
    expect(reportMarkdown).toContain('| kanjiMeaningsFromKanjidic | 1 |');
    expect('kanjiMeaningsFromFallback' in report.counts).toBe(false);
  });
});
