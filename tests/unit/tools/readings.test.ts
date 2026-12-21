/** The reading extractor (ADR-018, T-6-02). Every page here is invented: nothing comes from the fork (R24). */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContentPackSchema, type ReadingBlank } from '../../../src/content/schema';
import { PackBuildError } from '../../../tools/lib/pack/errors';
import {
  blankKind,
  bookRef,
  buildReading,
  htmlToNodes,
  lessonImageReader,
  parseBlank,
  readingSources,
  type ReadingSource,
} from '../../../tools/lib/pack/readings';
import { makeSyntheticPack } from '../../support/make-pack';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');

const source = (quizlet: string, patch: Partial<ReadingSource> = {}): ReadingSource => ({
  lesson: 3,
  slug: 'literacy-10',
  title: 'Reading Exercise: A synthetic walk',
  keywords: 'Synthetic I, Reading and Writing, page 12, problem II, synthetic',
  info: 'Read the <b>passage</b> and answer.',
  quizlet,
  ...patch,
});

const build = (quizlet: string, patch: Partial<ReadingSource> = {}) =>
  buildReading(source(quizlet, patch), 0, (file) => {
    if (file === 'pic.png') return PNG;
    throw new PackBuildError(`no picture ${file}`);
  });

describe('reading extractor', () => {
  it('R38: a reading page becomes a node tree with its passage, glossary, questions and pictures', () => {
    const { entry } = build(
      '<p class="sectionDesc3rd">よみもの</p>' +
        '<div class="sub-section text-passage vertical-text" style="color:red" id="x">' +
        '<ruby>山<rt>やま</rt></ruby>に\n  のぼります。<br>たのしい。</div>' +
        '<div class="vocab-key"><ruby>上る<rt>のぼる</rt></ruby>　to climb</div>' +
        '<div class="count-problems"><div class="problem">1. Where? {やま|山|answer}</div></div>' +
        '{!IMG|pic.png|a synthetic picture}',
    );
    expect(entry).toMatchObject({
      id: 'reading:3-literacy-10',
      lesson: 3,
      order: 0,
      title: 'A synthetic walk',
      ref: 'page 12, problem II',
    });
    expect(entry.instructions).toEqual(['Read the ', { t: 'b', c: ['passage'] }, ' and answer.']);
    expect(entry.body).toEqual([
      { t: 'p', roles: ['section'], c: ['よみもの'] },
      {
        t: 'div',
        roles: ['passage', 'vertical'],
        c: [{ t: 'ruby', base: '山', rt: 'やま' }, 'に のぼります。', { t: 'br' }, 'たのしい。'],
      },
      { t: 'div', roles: ['glossary'], c: [{ t: 'ruby', base: '上る', rt: 'のぼる' }, '　to climb'] },
      { t: 'div', c: [{ t: 'div', roles: ['problem'], c: ['1. Where? ', { t: 'blank', n: 0 }] }] },
      { t: 'img', file: 'pic.png', alt: 'a synthetic picture' },
    ]);
    expect(entry.blanks).toEqual([{ kind: 'auto', accepted: ['やま', '山'] }]);
    expect(entry.images).toEqual({ 'pic.png': `data:image/png;base64,${PNG.toString('base64')}` });
    // The entry passes the app's import check.
    const pack = makeSyntheticPack({ readings: [entry] });
    expect(ContentPackSchema.safeParse(pack).success).toBe(true);
  });

  it('R24: buttons, icons and decoration are dropped and counted; entities are decoded', () => {
    const { entry, dropped } = build(
      '<button class="button" onclick="GenkiInc()">+</button><i class="fa">&#xf061;</i>' +
        '<h3 style="x">&lt;Part 1&gt;</h3><strong>A&amp;B</strong><em>c</em><small>d</small>' +
        '<table class="email-table"><tr><td colspan="2" style="text-align:right;">e</td></tr></table><hr>' +
        '<ul><li>f&nbsp;g</li></ul><span class="t-green">h</span>',
    );
    expect(dropped).toEqual({ buttons: 1, icons: 1 });
    expect(entry.body).toEqual([
      { t: 'h', c: ['<Part 1>'] },
      { t: 'b', c: ['A&B'] },
      { t: 'i', c: ['c'] },
      { t: 'small', c: ['d'] },
      { t: 'table', c: [{ t: 'tr', c: [{ t: 'td', span: 2, roles: ['right'], c: ['e'] }] }] },
      { t: 'hr', c: [] },
      { t: 'ul', c: [{ t: 'li', c: ['f\u00a0g'] }] },
      { t: 'span', c: ['h'] },
    ]);
  });

  it('R24: an unknown tag fails the build and names the page', () => {
    expect(() => build('<div><video src="x"></video></div>')).toThrow(/unknown tag <video> in L3 literacy-10/);
    expect(() => build('{!IMG|missing.png|x}')).toThrow(PackBuildError);
  });

  it('R40: a blank keeps every accepted alternate, with %() groups expanded', () => {
    const blanks: ReadingBlank[] = [];
    htmlToNodes('{%(あの/この/)いぬ|%(a/b)c|answer}', 'test', { blanks, pictures: true });
    expect(blanks[0]?.accepted).toEqual(['あのいぬ', 'このいぬ', 'いぬ', 'ac', 'bc']);
    expect(parseBlank('ねこ|猫|answer')).toEqual({ kind: 'auto', accepted: ['ねこ', '猫'] });
    expect(parseBlank('ねこ|a cat')).toEqual({ kind: 'auto', accepted: ['ねこ'], hint: 'a cat' });
    expect(parseBlank('ねこ|ねこ|furigana')).toEqual({ kind: 'auto', accepted: ['ねこ'], furigana: 'ねこ' });
    expect(parseBlank('ねこ||width:200')).toEqual({ kind: 'auto', accepted: ['ねこ'], width: 200 });
    expect(parseBlank('ねこ|猫|answer;hint:an animal')).toEqual({
      kind: 'auto',
      accepted: ['ねこ', '猫'],
      hint: 'an animal',
    });
    expect(parseBlank('<ruby>猫<rt>ねこ</rt></ruby>')).toEqual({ kind: 'auto', accepted: ['猫'] });
    expect(parseBlank('')).toEqual({ kind: 'free', accepted: [] });
  });

  it('R9: a placeholder flag keeps its text as the hint shown in the field, as genki.js does', () => {
    expect(parseBlank('ねこ|a cat|placeholder')).toEqual({ kind: 'auto', accepted: ['ねこ'], hint: 'a cat' });
    expect(parseBlank('ねこ||placeholder:write it')).toEqual({ kind: 'auto', accepted: ['ねこ'], hint: 'write it' });
    expect(parseBlank('ねこ|a cat|width:90;placeholder:write it')).toEqual({
      kind: 'auto',
      accepted: ['ねこ'],
      hint: 'a cat',
      width: 90,
    });
    expect(parseBlank('ねこ|猫|answer;placeholder:animal')).toEqual({
      kind: 'auto',
      accepted: ['ねこ', '猫'],
      hint: 'animal',
    });
    expect(parseBlank('ねこ|猫|answer;hint:an animal;placeholder:animal')).toMatchObject({ hint: 'an animal' });
  });

  it('R9, R38: a blank or picture inside ruby, a button or an icon fails the build and names the page', () => {
    for (const html of [
      '<ruby>{こたえ}<rt>x</rt></ruby>',
      '<ruby>山<rt>{やま}</rt></ruby>',
      '<button>{!IMG|map.png|a map}</button>',
      '<i class="fa fa-x">{こたえ}</i>',
    ]) {
      expect(() => htmlToNodes(html, 'L4 test-page', { blanks: [], pictures: true })).toThrow(
        /a blank or picture inside <(ruby|button|i)> in L4 test-page/,
      );
    }
  });

  it('R41: blanks are sorted into automatic, self-marked and ungraded by their first accepted answer', () => {
    expect(blankKind('b')).toBe('auto');
    expect(blankKind('O')).toBe('auto');
    expect(blankKind('×')).toBe('auto');
    expect(blankKind('1200')).toBe('auto');
    expect(blankKind('やまのうえ')).toBe('auto');
    expect(blankKind('あいうえおかきくけこさしすせそ')).toBe('auto'); // 15 characters
    expect(blankKind('あいうえおかきくけこさしすせそた')).toBe('self'); // 16 characters
    expect(blankKind('He likes the mountain.')).toBe('self');
    expect(blankKind(undefined)).toBe('free');
  });

  it('R30, R38: the book reference keeps the part letter, every page and every problem', () => {
    const refs = [
      ['Synthetic I, page 46, problem I-A, synthetic', 'page 46, problem I-A'],
      ['Synthetic I, page 47, page 48, problem II-B, い-adjective', 'pages 47–48, problem II-B'],
      ['Synthetic II, page 86, page 87, page 88, synthetic', 'pages 86–88'],
      ['Synthetic II, page 276, problem I-A, problem I-B, synthetic', 'page 276, problems I-A, I-B'],
      ['Synthetic II, page 296, problem I-B, problem I-B, problem I-C', 'page 296, problems I-B, I-C'],
      ['Synthetic I, page 330 synthetic', 'page 330'],
      ['synthetic', ''],
    ] as const;
    expect(refs.map(([keywords]) => bookRef(keywords))).toEqual(refs.map(([, ref]) => ref));
  });

  it('R38: a reading without a "Reading Exercise:" prefix or a book page keeps its title and an empty ref', () => {
    const { entry } = build('x', { title: 'Synthetic page', keywords: 'synthetic' });
    expect(entry.title).toBe('Synthetic page');
    expect(entry.ref).toBe('');
    const french = build('x', { title: 'Reading Exercice : Une page' }).entry;
    expect(french.title).toBe('Une page');
  });

  it('R38: odd markup is read safely: entities, comments, a lone "<", stray close tags, ruby without furigana', () => {
    const nodes = htmlToNodes(
      '&#65;&#x42;&unknown;<!-- note -->a < b</div><ruby>山</ruby>' +
        '<ruby>川<rp>(</rp><rt>かわ</rt><rp>)</rp></ruby>{!AUDIO|track}' +
        '<button><span>x</span><br><hr></button><b>c</b> <i>d</i><div>e</div> <div>f</div>',
      'test',
      { blanks: [], pictures: true },
    );
    expect(nodes).toEqual([
      'AB&unknown;a < b山',
      { t: 'ruby', base: '川', rt: 'かわ' },
      { t: 'b', c: ['c'] },
      ' ',
      { t: 'i', c: ['d'] },
      { t: 'div', c: ['e'] },
      { t: 'div', c: ['f'] },
    ]);
    // Without a blank list, braces stay text (the instructions).
    expect(htmlToNodes('{a}', 'test', { blanks: null, pictures: false })).toEqual(['{a}']);
  });

  it('R30, R52: markup inside a ruby keeps the ruby whole, even a closing tag that matches an outer element', () => {
    const options = { blanks: null, pictures: false };
    expect(htmlToNodes('<span>a<ruby><span>見</span><rt>み</rt></ruby>る</span>', 'test', options)).toEqual([
      { t: 'span', c: ['a', { t: 'ruby', base: '見', rt: 'み' }, 'る'] },
    ]);
    expect(
      htmlToNodes(
        '<u><ruby><u>山</u><rt>やま</rt></ruby></u><strong><ruby>川<strong></strong><rt>かわ</rt></ruby></strong>',
        'test',
        options,
      ),
    ).toEqual([
      { t: 'u', c: [{ t: 'ruby', base: '山', rt: 'やま' }] },
      { t: 'b', c: [{ t: 'ruby', base: '川', rt: 'かわ' }] },
    ]);
    // A ruby inside a ruby joins its base and its reading to the outer one.
    expect(htmlToNodes('<ruby><ruby>漢<rt>かん</rt></ruby>字<rt>じ</rt></ruby>', 'test', options)).toEqual([
      { t: 'ruby', base: '漢字', rt: 'かんじ' },
    ]);
  });

  it('R24, R30: a ruby that is never closed, or a cell merged over rows, fails the build and names the page', () => {
    const read = (html: string) => () => htmlToNodes(html, 'L9 test', { blanks: null, pictures: false });
    const cell = '<table><tr><td><ruby>山<rt>やま</td></tr><tr><td>a <ruby>川<rt>かわ</rt></ruby> b</td></tr></table>';
    expect(read(cell)).toThrow(/a <ruby> is not closed in L9 test/);
    expect(read('<table><tr><td rowspan="2">a</td><td>b</td></tr></table>')).toThrow(/rowspan.* in L9 test/);
    expect(read('<table><tr><td rowspan="1">a</td></tr></table>')()).toEqual([
      { t: 'table', c: [{ t: 'tr', c: [{ t: 'td', c: ['a'] }] }] },
    ]);
  });

  it('R30: pictures can be read without blanks, and braces that are not pictures then stay text', () => {
    expect(htmlToNodes('{!IMG|pic.png|a <b>cat</b>} {a}', 'test', { blanks: null, pictures: true })).toEqual([
      { t: 'img', file: 'pic.png', alt: 'a cat' },
      ' {a}',
    ]);
    expect(htmlToNodes('{!IMG|pic.png|x}', 'test', { blanks: null, pictures: false })).toEqual(['{!IMG|pic.png|x}']);
  });

  it('R30, R52: links, struck, underlined and numbered text and the GSR text classes are kept', () => {
    const nodes = htmlToNodes(
      '<a href="#l1-p1" target="_blank">see</a><strike>no</strike><u>yes</u><ol><li>one</li></ol>' +
        '<span class="main-color">m</span><div class="example">e</div><div class="box-color">b</div>' +
        '<span class="t-bold">t</span><span class="spoiler">s</span>',
      'test',
      { blanks: null, pictures: false },
    );
    expect(nodes).toEqual([
      { t: 'span', c: ['see'] },
      { t: 's', c: ['no'] },
      { t: 'u', c: ['yes'] },
      { t: 'ol', c: [{ t: 'li', c: ['one'] }] },
      { t: 'span', c: ['m'], roles: ['emphasis'] },
      { t: 'div', c: ['e'], roles: ['example'] },
      { t: 'div', c: ['b'], roles: ['box'] },
      { t: 'span', c: ['t'], roles: ['bold'] },
      { t: 'span', c: ['s'] },
    ]);
  });

  it('R41: an answer of signs only is self-marked; an empty last segment is not a flag', () => {
    expect(blankKind('?!')).toBe('self');
    expect(parseBlank('ねこ|a cat|')).toEqual({ kind: 'auto', accepted: ['ねこ'], hint: 'a cat' });
  });

  it('R38: shared instructions give none, and a bare "Reading Exercise:" title is kept whole', () => {
    const { entry } = build('x', { info: '[Genki.lang.fill_in]', title: 'Reading Exercise:' });
    expect(entry.instructions).toEqual([]);
    expect(entry.title).toBe('Reading Exercise:');
  });

  it('R24: a picture with an odd name or type, or a missing picture file, fails the build', () => {
    expect(() => build('{!IMG|../x.png|a}')).toThrow(/not a plain PNG, JPEG or GIF/);
    expect(() => build('{!IMG|x.bmp|a}')).toThrow(/not a plain PNG, JPEG or GIF/);
    const root = mkdtempSync(join(tmpdir(), 'flashcardo-readings-'));
    try {
      const read = lessonImageReader(root);
      expect(() => read('none.png')).toThrow(/missing picture "none.png"/);
      expect(() => read('../none.png')).toThrow(PackBuildError);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('R24: a reading page whose quiz cannot be read fails the build and names the page', () => {
    const root = mkdtempSync(join(tmpdir(), 'flashcardo-readings-'));
    try {
      const page = (slug: string, script: string): void => {
        const dir = join(root, 'lessons-3rd', 'lesson-4', slug);
        mkdirSync(dir, { recursive: true });
        writeFileSync(join(dir, 'index.html'), `<title>Reading Exercise: x</title><script>${script}</script>`, 'utf8');
      };
      page('literacy-1', "Genki.generateQuiz({ type: 'fill', info: ['a'], quizlet: 'q' });");
      expect(readingSources(root)).toEqual([
        { lesson: 4, slug: 'literacy-1', title: 'Reading Exercise: x', keywords: '', info: '', quizlet: 'q' },
      ]);
      page('literacy-2', "Genki.generateQuiz({ type: 'fill', info: 'a', quizlet: ['q'] });");
      expect(() => readingSources(root)).toThrow(/not one HTML text/);
      page('literacy-2', 'throw new Error("broken")');
      expect(() => readingSources(root)).toThrow(/could not be read/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
