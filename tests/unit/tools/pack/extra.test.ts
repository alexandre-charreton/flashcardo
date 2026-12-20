import { describe, expect, it } from 'vitest';
import type { JishoEntry } from '../../../../tools/lib/gsr';
import { wordKey } from '../../../../tools/lib/pack/clean';
import { PackBuildError } from '../../../../tools/lib/pack/errors';
import { extraWords, parseJishoLabels } from '../../../../tools/lib/pack/extra';

// Synthetic dictionary entries only (R24): invented words and glosses, labels built for the test.
const e = (ja: string, en: string, l: string): JishoEntry => ({ ja, en, l });
const NO_DECK: ReadonlySet<string> = new Set();

function buildError(fn: () => unknown): PackBuildError {
  try {
    fn();
  } catch (err) {
    if (err instanceof PackBuildError) return err;
    throw err;
  }
  throw new Error('expected a PackBuildError');
}

describe('extraWords', () => {
  it('R29: Useful Expressions entries are added as expressions', () => {
    const { words, ignoredEntries } = extraWords([e('てすとです', 'syn this is a test', '会L3(e)')], NO_DECK);
    expect(words).toEqual([
      {
        source: 'ue',
        lesson: 3,
        subtype: 'expression',
        written: 'てすとです',
        reading: 'てすとです',
        meanings: ['syn this is a test'],
        hints: [],
        sourceIndex: 0,
      },
    ]);
    expect(ignoredEntries).toBe(0);
  });

  it('R29: reading-passage entries I, II and III are added as vocab', () => {
    const { words } = extraWords(
      [
        e('試一|しいち', 'syn one', '読L5-I'),
        e('試二|しに', 'syn two', '読L6-II'),
        e('試三|しさん', 'syn three', '読L7-III'),
      ],
      NO_DECK,
    );
    expect(words.map((w) => [w.written, w.reading, w.lesson, w.source, w.subtype])).toEqual([
      ['試一', 'しいち', 5, 'rw', 'vocab'],
      ['試二', 'しに', 6, 'rw', 'vocab'],
      ['試三', 'しさん', 7, 'rw', 'vocab'],
    ]);
  });

  it('R29: kanji-table, culture, workbook and main-list entries are not added', () => {
    const labels = ['読L5-漢字表', '(c)', 'ワークブック読L5', '会L3', '会G', 'Grammar Index', '巻末', '会L3(c)'];
    const result = extraWords(
      labels.map((l, i) => e(`てすと${i}`, 'syn word', l)),
      NO_DECK,
    );
    expect(result.words).toEqual([]);
    expect(result.ignoredEntries).toBe(labels.length);
  });

  it('R29: only 読L<n>-I, II and III count as reading-passage words, not ワークブック読L<n> or 読L<n>-漢字表', () => {
    const result = extraWords(
      [
        e('読一|よみいち', 'syn passage word', '読L4-I'),
        e('読二|よみに', 'syn workbook word', 'ワークブック読L4'),
        e('読三|よみさん', 'syn kanji table word', '読L4-漢字表'),
        e('読四|よみよん', 'syn other', '読L4-IV'),
      ],
      NO_DECK,
    );
    expect(result.words.map((w) => w.written)).toEqual(['読一']);
    expect(result.ignoredEntries).toBe(3);
  });

  it('R29: an entry with the same written form and reading as a deck word is not added', () => {
    const deck = new Set([wordKey('山試', 'やまし')]);
    const result = extraWords(
      [e('山試|やまし', 'syn deck word', '読L3-I'), e('山試|やまち', 'syn other reading', '読L3-I')],
      deck,
    );
    expect(result.words.map((w) => w.reading)).toEqual(['やまち']);
    expect(result.skippedAsDeckWord).toBe(1);
  });

  it('R29: the deck match ignores katakana versus hiragana, width and spaces', () => {
    const deck = new Set([wordKey('てすと語', 'てすとご')]);
    const result = extraWords([e('テスト　語|ﾃｽﾄ ご', 'syn test word', '会L3(e)')], deck);
    expect(result.words).toEqual([]);
    expect(result.skippedAsDeckWord).toBe(1);
  });

  it('R29: an entry listed in several lessons is added once, in its earliest lesson', () => {
    const result = extraWords(
      [
        e('重複|ちょうふく', 'syn first gloss', '読L9-I'),
        e('別|べつ', 'syn other', '読L9-II'),
        e('重複|ちょうふく', 'syn second gloss', '読L4-II, 読L12-III'),
      ],
      NO_DECK,
    );
    expect(result.words.map((w) => [w.written, w.lesson, w.sourceIndex, w.meanings])).toEqual([
      ['重複', 4, 0, ['syn first gloss']],
      ['別', 9, 1, ['syn other']],
    ]);
    expect(result.mergedDuplicates).toBe(1);
    // Several labels in one entry: the earliest lesson wins too.
    expect(extraWords([e('複|ふく', 'syn x', '読L9-I, 読L6-III')], NO_DECK).words[0]?.lesson).toBe(6);
  });

  it('R31: an entry that is a Useful Expression in any lesson is an expression', () => {
    const later = extraWords(
      [e('表現|ひょうげん', 'syn a', '読L3-I'), e('表現|ひょうげん', 'syn b', '会L8(e)')],
      NO_DECK,
    );
    expect(later.words).toHaveLength(1);
    expect(later.words[0]).toMatchObject({ lesson: 3, source: 'rw', subtype: 'expression' });
    const same = extraWords([e('表現|ひょうげん', 'syn a', '読L3-I, 会L3(e)')], NO_DECK);
    expect(same.words[0]).toMatchObject({ lesson: 3, source: 'ue', subtype: 'expression' });
  });

  it('R29: within a lesson Useful Expressions come before reading-passage words, each in source order', () => {
    const { words } = extraWords(
      [
        e('甲|こう', 'syn a', '読L5-I'),
        e('乙|おつ', 'syn b', '会L5(e)'),
        e('丙|へい', 'syn c', '読L5-II'),
        e('丁|てい', 'syn d', '会L4(e)'),
        e('戊|ぼ', 'syn e', '会L5(e)'),
      ],
      NO_DECK,
    );
    expect(words.map((w) => [w.written, w.lesson, w.source, w.sourceIndex])).toEqual([
      ['丁', 4, 'ue', 3],
      ['乙', 5, 'ue', 1],
      ['戊', 5, 'ue', 4],
      ['甲', 5, 'rw', 0],
      ['丙', 5, 'rw', 2],
    ]);
  });

  it('R29: labels separated by commas or semicolons are both understood', () => {
    expect(parseJishoLabels('会G; 読L7-II')).toEqual({ ue: [], rw: [7] });
    expect(parseJishoLabels('巻末,会L2(e) , 読L11-III;会L13(e)')).toEqual({ ue: [2, 13], rw: [11] });
    expect(parseJishoLabels('')).toEqual({ ue: [], rw: [] });
  });

  it('R34: a usage hint in a dictionary entry becomes a hint', () => {
    const { words } = extraWords([e('着試|きし＋を', 'syn to wear + on the body; syn to test', '読L6-I')], NO_DECK);
    expect(words[0]).toMatchObject({
      written: '着試',
      reading: 'きし',
      meanings: ['syn to wear', 'syn to test'],
      hints: ['+ を', '+ on the body'],
    });
  });

  it('R29: a kana-only entry uses its kana as the written form', () => {
    const { words } = extraWords([e('<b>すし</b>', 'syn&nbsp;rice dish', '読L3-I')], NO_DECK);
    expect(words[0]).toMatchObject({ written: 'すし', reading: 'すし', meanings: ['syn rice dish'] });
  });

  it('R29: an entry without a reading or meaning fails the build with its index', () => {
    const ok = e('良|りょう', 'syn good', '読L3-I');
    for (const [bad, index] of [
      [e('空|', 'syn empty reading', '読L3-I'), 1],
      [e('空|くう', '', '読L3-I'), 1],
      [e('空|くう', '+ only a hint', '会L3(e)'), 1],
    ] as const) {
      const error = buildError(() => extraWords([ok, bad], NO_DECK));
      expect(error.ref).toBe(`jisho entry ${index}`);
    }
    // An entry with no qualifying label is ignored before it is checked.
    expect(extraWords([e('空|', '', '会L3')], NO_DECK).ignoredEntries).toBe(1);
  });

  it('R29: an entry labelled with a lesson outside 0–23 fails the build instead of being left out', () => {
    const ok = e('良|りょう', 'syn good', '読L3-I');
    for (const label of ['会L24(e)', '読L25-II']) {
      const error = buildError(() => extraWords([ok, e('空|くう', 'syn sky', label)], NO_DECK));
      expect(error.ref).toBe('jisho entry 1');
      expect(error.message).toContain('lesson');
    }
    expect(
      extraWords([e('空|くう', 'syn sky', '会L0(e)'), e('海|うみ', 'syn sea', '読L23-III')], NO_DECK).words,
    ).toHaveLength(2);
  });
});
