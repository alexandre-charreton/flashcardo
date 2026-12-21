/** The grammar extractor (ADR-020 §5–§8, T-7-02). Every page here is invented: nothing comes from the fork (R24). */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { PackBuildError } from '../../../tools/lib/pack/errors';
import {
  buildGrammarItem,
  buildGrammarPoint,
  grammarIndex,
  grammarReportSection,
  grammarSources,
  type GrammarIndexSection,
  type GrammarSource,
} from '../../../tools/lib/pack/grammar';
import {
  grammarIndexHtml,
  writeGsrTree,
  type SyntheticGrammarPage,
  type SyntheticGrammarSection,
} from '../../support/make-gsr';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const readImage = (file: string): Buffer => {
  if (file === 'cat.png') return PNG;
  throw new PackBuildError(`missing picture "${file}"`);
};

const SECTIONS: SyntheticGrammarSection[] = [
  {
    id: 'l3-p1',
    number: 1,
    title: 'Xを<ruby>見<rt>み</rt></ruby>ます',
    ref: 'Synthetic I: p.10-11',
    body:
      '<table class="table grammar-table"><tr><td>みる</td><td class="main-color">みます</td></tr></table>' +
      '<div class="example">ねこを みます。</div><button>Toggle</button><i class="fa">&#xf00c;</i>',
  },
  {
    id: 'l3-p2',
    number: 2,
    title: 'Second point',
    ref: 'Synthetic I: p.12',
    body: '<p>Another <a href="#x">point</a>.</p>',
  },
];
const INDEX = grammarIndex(grammarIndexHtml(SECTIONS));

const cue = (question: string, answers: string[]) => ({ question, answers });

/** A practice page: multiple choice, then typed (the typed variant is never read). */
const PRACTICE: SyntheticGrammarPage = {
  lesson: 3,
  slug: 'grammar-2',
  title: 'Exercice: A synthetic point 1',
  keywords: 'Synthetic I, Lesson 3, page 40, problem II, synthetic',
  type: ['multi', 'fill'],
  info: [
    'Choose the right form. See {!GRI|this point|l3-p1} and {!GRI|that one|l3-p2}.<br><small>Synthetic.</small>',
    'Type the form.',
  ],
  quizlet: [
    [
      cue('みる', ['Aみます。', 'みるます。', 'みあす。', 'みいます。']),
      { text: 'A read-only block.' },
      cue('{!IMG|cat.png|a <b>cat</b>} ねこ', ['Aねこです。', 'Aねこでございます。', '!Aねこ？', 'いぬです。']),
      cue('<span class="t-bold">たべる</span>', ['たべるます。', 'Aたべます。<i class="fa">&#xf00c;</i>']),
    ],
    '{みます}',
  ],
};
const MULTI_ONLY: SyntheticGrammarPage = {
  lesson: 3,
  slug: 'grammar-10',
  title: 'Exercice: Lesson 3 Counting things',
  keywords: 'synthetic',
  type: 'multi',
  info: 'Pick one.',
  quizlet: [cue('いち', ['Aひとつ', 'ふたつ', 'みっつ'])],
};
const FILL_ONLY: SyntheticGrammarPage = {
  lesson: 4,
  slug: 'grammar-1',
  title: 'Exercice: Typed only',
  keywords: 'synthetic',
  type: 'fill',
  info: 'Type it.',
  quizlet: '{みます}',
};
const NO_INSTRUCTION: SyntheticGrammarPage = {
  lesson: 4,
  slug: 'grammar-2',
  title: 'Review: Synthetic review',
  keywords: 'synthetic',
  type: ['multi', 'fill'],
  info: { js: '[Genki.lang.std_multi, Genki.lang.std_fill]' },
  quizlet: [[cue('くる', ['Aきます。', 'くります。'])], '{きます}'],
};

const source = (page: SyntheticGrammarPage, quiz: Partial<GrammarSource['quiz']> = {}): GrammarSource => ({
  lesson: page.lesson,
  slug: page.slug,
  title: page.title,
  keywords: page.keywords,
  quiz: {
    type: page.type as string | string[],
    info: page.info,
    quizlet: page.quizlet,
    ...quiz,
  },
});

const dirs: string[] = [];
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});
function tree(pages: readonly SyntheticGrammarPage[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'flashcardo-grammar-'));
  dirs.push(dir);
  return writeGsrTree(dir, { grammarPages: pages, grammarIndex: SECTIONS });
}

function buildError(run: () => unknown): PackBuildError {
  try {
    run();
  } catch (e) {
    if (e instanceof PackBuildError) return e;
    throw e;
  }
  throw new Error('expected a PackBuildError');
}

describe('grammar extractor', () => {
  it('R30: a grammar page with a multiple-choice variant becomes one item with its instruction and its cues', () => {
    const { item, report } = buildGrammarItem(source(PRACTICE), INDEX, readImage);
    expect(item).toMatchObject({
      id: 'lesson:gr:3-grammar-2',
      category: 'lesson',
      subtype: 'grammar',
      lesson: 3,
      title: 'Xを見ます',
      pointId: 'l3-p1',
      ref: 'page 40, problem II',
    });
    // The link labels stay as text; the link itself is not kept.
    expect(item.instruction).toEqual([
      'Choose the right form. See this point and that one.',
      { t: 'br' },
      { t: 'small', c: ['Synthetic.'] },
    ]);
    // The read-only block is skipped; options keep their source order, the `A` and `!` marks are removed.
    expect(item.cues).toEqual([
      { prompt: ['みる'], options: [['みます。'], ['みるます。'], ['みあす。'], ['みいます。']], correct: [0] },
      {
        prompt: [{ t: 'img', file: 'cat.png', alt: 'a cat' }, ' ねこ'],
        options: [['ねこです。'], ['ねこでございます。'], ['Aねこ？'], ['いぬです。']],
        correct: [0, 1],
      },
      {
        prompt: [{ t: 'span', c: ['たべる'], roles: ['bold'] }],
        options: [['たべるます。'], ['たべます。']],
        correct: [1],
      },
    ]);
    expect(item.images).toEqual({ 'cat.png': `data:image/png;base64,${PNG.toString('base64')}` });
    expect(report).toEqual({
      id: 'lesson:gr:3-grammar-2',
      lesson: 3,
      cues: 3,
      options: 10,
      severalCorrect: 1,
      textBlocks: 1,
      pictures: 1,
      dropped: 1,
      instruction: true,
      linked: true,
    });
  });

  it('R30: a page without a link takes its title without the "Exercice:" and "Lesson n" prefixes', () => {
    const { item } = buildGrammarItem(source(MULTI_ONLY), INDEX, readImage);
    expect(item).toMatchObject({ id: 'lesson:gr:3-grammar-10', title: 'Counting things', ref: '' });
    expect(item.pointId).toBeUndefined();
    expect(item.cues).toEqual([{ prompt: ['いち'], options: [['ひとつ'], ['ふたつ'], ['みっつ']], correct: [0] }]);
    expect(buildGrammarItem(source(NO_INSTRUCTION), INDEX, readImage).item.title).toBe('Review: Synthetic review');
  });

  it('R30: a page without a multiple-choice variant or without an instruction is named in the build report', () => {
    const root = tree([PRACTICE, MULTI_ONLY, FILL_ONLY, NO_INSTRUCTION]);
    const { sources, leftOut } = grammarSources(root);
    // GSR page order inside a lesson: grammar-2 before grammar-10.
    expect(sources.map((s) => `${String(s.lesson)} ${s.slug}`)).toEqual(['3 grammar-2', '3 grammar-10', '4 grammar-2']);
    expect(leftOut).toEqual(['L4 grammar-1']);
    const built = sources.map((s) => buildGrammarItem(s, INDEX, readImage));
    const silent = built[2];
    expect(silent?.item.instruction).toEqual([]);
    expect(silent?.report.instruction).toBe(false);
    const section = grammarReportSection(
      built.map((b) => b.report),
      leftOut,
      1,
    ).join('\n');
    expect(section).toContain('## Grammar (3 items, 1 points)');
    expect(section).toContain('| lesson:gr:3-grammar-2 | 3 | 3 | 10 | 1 | 1 | 1 | 1 | yes | yes |');
    expect(section).toMatch(/Left out \(no multiple-choice variant\)\n\n- L4 grammar-1/);
    expect(section).toMatch(/Without an instruction\n\n- lesson:gr:4-grammar-2/);
    expect(section).toMatch(/Without a grammar-index link\n\n- lesson:gr:3-grammar-10\n- lesson:gr:4-grammar-2/);
    // Ids and counts only: no page text (R24).
    expect(section).not.toContain('みる');
  });

  it("R52: the linked grammar-index section gives the point's name and explanation", () => {
    expect([...INDEX.keys()]).toEqual(['l3-p1', 'l3-p2', 'note-1']);
    const section = INDEX.get('l3-p1') as GrammarIndexSection;
    expect(section).toMatchObject({ id: 'l3-p1', title: 'Xを見ます', ref: 'Synthetic I: p.10-11' });
    const point = buildGrammarPoint(section);
    expect(point).toEqual({
      id: 'l3-p1',
      lesson: 3,
      title: 'Xを見ます',
      ref: 'Synthetic I: p.10-11',
      body: [
        {
          t: 'table',
          c: [
            {
              t: 'tr',
              c: [
                { t: 'td', c: ['みる'] },
                { t: 'td', c: ['みます'], roles: ['emphasis'] },
              ],
            },
          ],
        },
        { t: 'div', c: ['ねこを みます。'], roles: ['example'] },
      ],
    });
    // The last section of a lesson stops before the next heading; its closing markup is dropped.
    expect(buildGrammarPoint(INDEX.get('l3-p2') as GrammarIndexSection).body).toEqual([
      { t: 'p', c: ['Another ', { t: 'span', c: ['point'] }, '.'] },
    ]);
  });

  it('R24: a damaged grammar page fails the build and names the page', () => {
    const [cues] = PRACTICE.quizlet as [unknown[], string];
    const first = cues[0];
    const cases: [Partial<GrammarSource['quiz']>, RegExp][] = [
      [{ quizlet: [[cue('x', ['a', 'b'])], ''] }, /no option marked correct in cue 1/],
      [{ quizlet: [[cue('x', ['Aa', 'Ab'])], ''] }, /only correct options in cue 1/],
      [{ quizlet: [[cue('x', ['Aa'])], ''] }, /2 to 6 options in cue 1/],
      [{ quizlet: [[cue('x', ['Aa', 'b', 'c', 'd', 'e', 'f', 'g'])], ''] }, /2 to 6 options in cue 1/],
      // An icon is dropped: an option or a cue of nothing else would be a blank button or prompt.
      [{ quizlet: [[cue('x', ['Aa', '<i class="fa">&#xf00d;</i>'])], ''] }, /option 2 of cue 1 is empty/],
      [{ quizlet: [[cue('<b> </b>', ['Aa', 'b'])], ''] }, /cue 1 has no text or picture/],
      [{ quizlet: [[first, { question: 'x', answers: 'Aa' }], ''] }, /cue 2 is not a question with options/],
      [{ quizlet: [[{ text: 'only text' }], ''] }, /no multiple-choice cue/],
      [{ quizlet: ['not a list', ''] }, /multiple-choice variant is not a list/],
      [{ info: ['{!GRI|gone|l9-p9}', ''] }, /grammar-index section "l9-p9"/],
      [{ quizlet: [[cue('<blink>x</blink>', ['Aa', 'b'])], ''] }, /unknown tag <blink>/],
    ];
    for (const [quiz, message] of cases) {
      const error = buildError(() => buildGrammarItem(source(PRACTICE, quiz), INDEX, readImage));
      expect(error.message, JSON.stringify(quiz).slice(0, 60)).toMatch(message);
      expect(error.message).toContain('L3 grammar-2');
    }
    const missing = buildError(() =>
      buildGrammarItem(source(PRACTICE, { quizlet: [[cue('{!IMG|gone.png|x}', ['Aa', 'b'])], ''] }), INDEX, readImage),
    );
    expect(missing.message).toMatch(/gone\.png/);
    const odd = buildError(() => buildGrammarItem({ ...source(PRACTICE), slug: 'grammar_2' }, INDEX, readImage));
    expect(odd.message).toMatch(/not a plain page name/);
  });

  it('R24: a grammar page that cannot be read fails the build and names it', () => {
    const root = tree([PRACTICE]);
    const path = join(root, 'lessons-3rd', 'lesson-3', 'grammar-2', 'index.html');
    // A page whose script does not run.
    writeFileSync(path, readFileSync(path, 'utf8').replace('Genki.generateQuiz({', 'Genki.generateQuiz({ oops'));
    expect(buildError(() => grammarSources(root)).message).toMatch(/L3 grammar-2/);
  });

  it('R52: a grammar index with the same section twice fails the build', () => {
    const twice = grammarIndexHtml([...SECTIONS, SECTIONS[0] as SyntheticGrammarSection]);
    expect(buildError(() => grammarIndex(twice)).message).toMatch(/section "l3-p1" twice/);
    // A heading that is not a grammar point (a note) cannot be one.
    expect(buildError(() => buildGrammarPoint(INDEX.get('note-1') as GrammarIndexSection)).message).toMatch(
      /"note-1", which is not a grammar point/,
    );
  });
});
