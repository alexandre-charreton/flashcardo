import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listLessonPages, type GsrPage, type QuizConfig } from '../../../../tools/lib/gsr';
import { PackBuildError } from '../../../../tools/lib/pack/errors';
import {
  kanjiCurriculum,
  kanjiItems,
  parseKanjiMeaningOverrides,
  splitForkMeaning,
  type GenkiKanji,
} from '../../../../tools/lib/pack/kanji';
import { parseKanjidic } from '../../../../tools/lib/pack/kanjidic';
import { writeGsrTree } from '../../../support/make-gsr';
import { makeKanjidicXml } from '../../../support/make-kanjidic';

// Synthetic data only (R24): common kanji, readings written for the test, invented meaning values. Nothing comes
// from the GSR fork or KANJIDIC2.
const L3_READINGS = { 山: 'さん|やま', 川: '|かわ', 日: 'にち、じつ|ひ、か' };
// Same key set as L3_READINGS, other order; 川 is blank (→ KANJIDIC2 fallback).
const L3_MEANINGS = { 日: 'syn sun; syn day', 川: '  ', 山: 'test mountain; peak' };
// Decoy meanings page: a subset of the kanji, with kana in the value. Must be ignored.
const L3_DECOY = { 山: 'さん；syn decoy' };
const L4_READINGS = { 本: 'ほん', 々: 'repetition', 円: 'えん|' };
const L4_MEANINGS = { 本: 'sens inventé; Livré (test)', 々: 'syn repeat mark', 円: ' a ;b; ; c;d' };

const KANJIDIC = parseKanjidic(
  makeKanjidicXml([
    {
      literal: '川',
      meanings: ['dic river', 'dic stream', 'dic brook', 'dic creek'],
      frenchMeanings: ['rivière inventée'],
      on: ['セン'],
      kun: ['かわ'],
    },
    { literal: '山', meanings: ['dic mountain'], on: ['サン'], kun: ['やま'] },
  ]),
);
const NO_OVERRIDES: ReadonlyMap<string, readonly string[]> = new Map();

function page(lesson: number, slug: string, quiz: QuizConfig | null): GsrPage {
  return {
    lesson,
    slug,
    path: `lesson-${lesson}/${slug}/index.html`,
    title: '',
    description: '',
    keywords: '',
    source: '',
    usesGetAlts: false,
    quiz,
    evalError: null,
  };
}
const readingsPage = (lesson: number, slug: string, quizlet: unknown): GsrPage =>
  page(lesson, slug, { format: 'kanji', readings: true, quizlet });
const meaningsPage = (lesson: number, slug: string, quizlet: unknown): GsrPage =>
  page(lesson, slug, { format: 'kanji', meanings: true, quizlet });

function buildError(fn: () => unknown): PackBuildError {
  try {
    fn();
  } catch (e) {
    if (e instanceof PackBuildError) return e;
    throw e;
  }
  throw new Error('expected a PackBuildError');
}

function genki(kanji: string, forkMeanings: readonly string[], on: string[] = [], kun: string[] = []): GenkiKanji {
  return { kanji, lesson: 3, order: 0, on, kun, forkMeanings };
}

describe('kanjiCurriculum (synthetic GSR tree)', () => {
  let root: string;
  let pages: GsrPage[];
  let byKanji: Map<string, GenkiKanji>;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'flashcardo-gsr-'));
    writeGsrTree(root, {
      kanjiPages: [
        { lesson: 3, quizlet: L3_READINGS },
        { lesson: 3, quizlet: L3_MEANINGS, kind: 'meanings' },
        { lesson: 3, quizlet: L3_DECOY, kind: 'meanings' },
        { lesson: 4, quizlet: L4_READINGS },
        { lesson: 4, quizlet: L4_MEANINGS, kind: 'meanings' },
      ],
    });
    pages = listLessonPages(join(root, 'lessons-3rd'));
    byKanji = new Map(kanjiCurriculum(pages).map((k) => [k.kanji, k]));
  });
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('R6, R26: kanji come from the readings pages in lesson order, then page order', () => {
    // Pages given in reverse: the lesson order must come from sorting, the kanji order from the readings page.
    const curriculum = kanjiCurriculum([...pages].reverse());
    expect(curriculum.map((k) => [k.kanji, k.lesson, k.order])).toEqual([
      ['山', 3, 0],
      ['川', 3, 1],
      ['日', 3, 2],
      ['本', 4, 3],
      ['々', 4, 4],
      ['円', 4, 5],
    ]);
  });

  it('R26: meanings come from the fork\'s meanings page, split on ";", at most 3', () => {
    expect(byKanji.get('日')?.forkMeanings).toEqual(['syn sun', 'syn day']);
    expect(byKanji.get('山')?.forkMeanings).toEqual(['test mountain', 'peak']);
    expect(byKanji.get('円')?.forkMeanings).toEqual(['a', 'b', 'c']);
    expect(byKanji.get('川')?.forkMeanings).toEqual([]);
  });

  it('R26: French meanings from the fork are kept as is', () => {
    expect(byKanji.get('本')?.forkMeanings).toEqual(['sens inventé', 'Livré (test)']);
  });

  it('R26: a meanings page whose kanji differ from the readings page is ignored', () => {
    // The decoy page (a subset, with kana) sits in lesson 3 next to the real meanings page.
    expect(pages.filter((p) => p.lesson === 3 && p.quiz?.meanings === true)).toHaveLength(2);
    expect(byKanji.get('山')?.forkMeanings).toEqual(['test mountain', 'peak']);
  });

  it("R27: Genki readings are split into on'yomi and kun'yomi, in hiragana", () => {
    expect(byKanji.get('日')).toMatchObject({ on: ['にち', 'じつ'], kun: ['ひ', 'か'] });
    expect(byKanji.get('山')).toMatchObject({ on: ['さん'], kun: ['やま'] });
    const [comma] = kanjiCurriculum([
      readingsPage(5, 'literacy-1', { 生: ' せい, しょう |い、 う' }),
      meaningsPage(5, 'literacy-2', { 生: 'syn life' }),
    ]);
    expect(comma).toMatchObject({ on: ['せい', 'しょう'], kun: ['い', 'う'] });
    const threeParts = buildError(() =>
      kanjiCurriculum([
        readingsPage(5, 'literacy-1', { 生: 'せい|い|う' }),
        meaningsPage(5, 'literacy-2', { 生: 'syn life' }),
      ]),
    );
    expect(threeParts.ref).toBe('kanji 生');
  });

  it("R27: a kanji with only on'yomi or only kun'yomi is accepted", () => {
    expect(byKanji.get('本')).toMatchObject({ on: ['ほん'], kun: [] });
    expect(byKanji.get('円')).toMatchObject({ on: ['えん'], kun: [] });
    expect(byKanji.get('川')).toMatchObject({ on: [], kun: ['かわ'] });
  });

  it('R26: an entry without kana (the iteration mark) has no readings', () => {
    expect(byKanji.get('々')).toMatchObject({ on: [], kun: [], forkMeanings: ['syn repeat mark'] });
  });
});

describe('kanjiCurriculum errors', () => {
  it('R26: a lesson without exactly one matching meanings page fails the build with the lesson named', () => {
    const readings = readingsPage(6, 'literacy-1', { 山: 'さん' });
    const none = buildError(() => kanjiCurriculum([readings]));
    expect(none.ref).toBe('lesson 6');
    expect(none.message).toBe('expected one kanji meanings page, found 0');
    const two = buildError(() =>
      kanjiCurriculum([
        readings,
        meaningsPage(6, 'literacy-2', { 山: 'syn a' }),
        meaningsPage(6, 'literacy-3', { 山: 'syn b' }),
      ]),
    );
    expect(two.ref).toBe('lesson 6');
    expect(two.message).toBe('expected one kanji meanings page, found 2');
    // A meanings page in another lesson does not count.
    const elsewhere = buildError(() => kanjiCurriculum([readings, meaningsPage(7, 'literacy-2', { 山: 'syn a' })]));
    expect(elsewhere.message).toBe('expected one kanji meanings page, found 0');
  });

  it('R27: a reading that is not hiragana fails the build with the kanji named', () => {
    for (const value of ['サン|やま', 'さん|やま.い', 'さんx']) {
      const error = buildError(() =>
        kanjiCurriculum([readingsPage(5, 'literacy-1', { 山: value }), meaningsPage(5, 'literacy-2', { 山: 'syn a' })]),
      );
      expect(error.ref).toBe('kanji 山');
    }
  });

  it('R26: a duplicate kanji or two readings pages for one lesson fail the build', () => {
    const duplicate = buildError(() =>
      kanjiCurriculum([
        readingsPage(3, 'literacy-1', { 山: 'さん' }),
        meaningsPage(3, 'literacy-2', { 山: 'syn a' }),
        readingsPage(4, 'literacy-1', { 山: 'さん' }),
        meaningsPage(4, 'literacy-2', { 山: 'syn b' }),
      ]),
    );
    expect(duplicate.ref).toBe('kanji 山');
    const twoPages = buildError(() =>
      kanjiCurriculum([
        readingsPage(3, 'literacy-1', { 山: 'さん' }),
        readingsPage(3, 'literacy-3', { 川: 'せん' }),
        meaningsPage(3, 'literacy-2', { 山: 'syn a' }),
        meaningsPage(3, 'literacy-4', { 川: 'syn b' }),
      ]),
    );
    expect(twoPages.ref).toBe('lesson 3');
    expect(twoPages.message).toBe('two kanji readings pages for one lesson');
    expect(duplicate.message).toBe('duplicate kanji in the readings pages');
  });

  it('R26: a malformed kanji page fails the build with the page or kanji named', () => {
    const noQuizlet = buildError(() => kanjiCurriculum([readingsPage(3, 'literacy-1', ['山'])]));
    expect(noQuizlet.ref).toBe('lesson 3 (literacy-1)');
    const longKey = buildError(() =>
      kanjiCurriculum([
        readingsPage(3, 'literacy-1', { 山川: 'さん' }),
        meaningsPage(3, 'literacy-2', { 山川: 'syn a' }),
      ]),
    );
    expect(longKey.ref).toBe('kanji 山川');
    const nonStringReading = buildError(() =>
      kanjiCurriculum([readingsPage(3, 'literacy-1', { 山: 1 }), meaningsPage(3, 'literacy-2', { 山: 'syn a' })]),
    );
    expect(nonStringReading.message).toBe('a readings value is not a string');
    const nonStringMeaning = buildError(() =>
      kanjiCurriculum([readingsPage(3, 'literacy-1', { 山: 'さん' }), meaningsPage(3, 'literacy-2', { 山: null })]),
    );
    expect(nonStringMeaning.message).toBe('a meanings value is not a string');
    // Pages outside lessons 3–23 or of another format are not kanji pages.
    expect(
      kanjiCurriculum([
        readingsPage(2, 'literacy-1', { 山: 'さん' }),
        page(5, 'vocab-1', { format: 'vocab', readings: true, quizlet: { 山: 'さん' } }),
        page(5, 'none', null),
      ]),
    ).toEqual([]);
  });
});

describe('splitForkMeaning', () => {
  it('R26: a fork meaning that contains kana or HTML fails the build with the kanji named', () => {
    for (const value of ['やま', 'syn ヤマ', 'syn <b>bold</b>', 'syn<br/>', '<!-- x -->']) {
      expect(buildError(() => splitForkMeaning('山', value)).ref).toBe('kanji 山');
    }
    expect(splitForkMeaning('山', 'syn a < b')).toEqual(['syn a < b']);
  });
});

describe('kanjiItems', () => {
  const curriculum: GenkiKanji[] = [
    { kanji: '山', lesson: 3, order: 0, on: ['さん'], kun: ['やま'], forkMeanings: ['test mountain'] },
    { kanji: '川', lesson: 3, order: 1, on: [], kun: ['かわ'], forkMeanings: [] },
    { kanji: '日', lesson: 3, order: 2, on: ['にち'], kun: ['ひ'], forkMeanings: ['syn sun', 'syn day'] },
    { kanji: '々', lesson: 4, order: 3, on: [], kun: [], forkMeanings: ['syn repeat mark'] },
  ];
  const overrides = new Map([['山', ['over mountain']]]);

  it("R26: a kanji missing from the fork's meanings gets its KANJIDIC2 meanings", () => {
    const { items } = kanjiItems(curriculum, KANJIDIC, NO_OVERRIDES);
    // First 3 English meanings, file order; the French one is never used.
    expect(items[1]?.meanings).toEqual(['dic river', 'dic stream', 'dic brook']);
    // KANJIDIC2 is only a fallback: 山 has a fork meaning and a KANJIDIC2 one.
    expect(items[0]?.meanings).toEqual(['test mountain']);
  });

  it('R26: an override replaces the fork meanings', () => {
    const { items } = kanjiItems(curriculum, KANJIDIC, overrides);
    expect(items[0]?.meanings).toEqual(['over mountain']);
    expect(items[2]?.meanings).toEqual(['syn sun', 'syn day']);
  });

  it('R26: a kanji with no meaning anywhere fails the build', () => {
    const error = buildError(() => kanjiItems([genki('円', [], ['えん'])], KANJIDIC, NO_OVERRIDES));
    expect(error.message).toBe('no meaning for kanji 円');
    expect(error.ref).toBe('kanji 円');
  });

  it('R26: the meaning sources are counted (override, fork, KANJIDIC2)', () => {
    const { items, counts } = kanjiItems(curriculum, KANJIDIC, overrides);
    expect(counts).toEqual({ fromOverride: 1, fromFork: 2, fromKanjidic: 1, withoutReadings: 1 });
    expect(items[2]).toEqual({
      id: 'kanji:日',
      category: 'kanji',
      subtype: 'kanji',
      lesson: 3,
      order: 2,
      kanji: '日',
      on: ['にち'],
      kun: ['ひ'],
      meanings: ['syn sun', 'syn day'],
      alsoRead: [],
    });
  });

  it('R27: a kanji lists the dictionary readings that Genki does not teach, stems and whole words, in hiragana', () => {
    const dictionary = parseKanjidic(
      makeKanjidicXml([
        { literal: '山', meanings: [], on: ['サン', 'セン'], kun: ['やま', 'やま.しい', 'む.れる', '-む', 'x・y'] },
      ]),
    );
    const { items } = kanjiItems([genki('山', ['syn'], ['さん'], ['やま'])], dictionary, NO_OVERRIDES);
    expect(items[0]?.alsoRead).toEqual(['せん', 'む', 'やましい', 'むれる']);
    expect([items[0]?.on, items[0]?.kun]).toEqual([['さん'], ['やま']]);
  });
});

describe('parseKanjiMeaningOverrides', () => {
  it('R26: malformed override files are rejected with a clear message', () => {
    const ok = parseKanjiMeaningOverrides('{ "山": ["  over mountain ", "over peak"] }');
    expect([...ok]).toEqual([['山', ['over mountain', 'over peak']]]);
    expect(parseKanjiMeaningOverrides('{}').size).toBe(0);
    const cases: [string, RegExp][] = [
      ['{ "山": ["x"', /not valid JSON/],
      ['["山"]', /must be a JSON object/],
      ['null', /must be a JSON object/],
      ['{ "山川": ["x"] }', /override key "山川" must be exactly one kanji/],
      ['{ "山": [] }', /override for kanji 山 must be a list of 1 to 3 non-empty strings/],
      ['{ "山": ["a", "b", "c", "d"] }', /1 to 3/],
      ['{ "山": ["  "] }', /1 to 3/],
      ['{ "山": [1] }', /1 to 3/],
      ['{ "山": "x" }', /1 to 3/],
    ];
    for (const [text, message] of cases) {
      const error = buildError(() => parseKanjiMeaningOverrides(text));
      expect(error.message).toMatch(message);
      expect(error.ref).toBe('overrides/kanji-meanings.json');
    }
  });
});
