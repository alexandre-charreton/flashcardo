import { describe, expect, it } from 'vitest';
import type { WrittenSegment } from '../../../src/domain/items';
import {
  foldKatakana,
  furiganaVisible,
  isKanjiChar,
  kanjiOfWritten,
  readingVariants,
  segmentWrittenForm,
  type ReadingCandidates,
} from '../../../src/domain/writtenForm';

// Common words with readings written for the test (synthetic, R24).
const C: ReadingCandidates = new Map([
  ['食', ['しょく', 'た']],
  ['学', ['がく']],
  ['生', ['せい', 'しょう', 'い']],
  ['校', ['こう']],
  ['時', ['じ', 'とき']],
  ['今', ['こん', 'いま']],
  ['日', ['にち', 'に', 'ひ', 'か']],
  ['局', ['きょく']],
  ['間', ['かん', 'あいだ']],
  ['茶', ['ちゃ', 'さ']],
  ['本', ['ほん', 'もと']],
  ['一', ['いち']],
  ['回', ['かい']],
]);

const learnedSet =
  (...kanji: string[]) =>
  (k: string): boolean =>
    kanji.includes(k);

describe('segmentWrittenForm', () => {
  it('R36: a kana-only word has one segment without furigana', () => {
    expect(segmentWrittenForm('すし', 'すし', C)).toEqual({ segments: [{ text: 'すし', kanji: [] }], kind: 'none' });
    expect(segmentWrittenForm('カメラ', 'カメラ', C)).toEqual({
      segments: [{ text: 'カメラ', kanji: [] }],
      kind: 'none',
    });
  });

  it('R36: okurigana stays outside the kanji segment (食べる → 食/た + べる)', () => {
    expect(segmentWrittenForm('食べる', 'たべる', C)).toEqual({
      segments: [
        { text: '食', reading: 'た', kanji: ['食'] },
        { text: 'べる', kanji: [] },
      ],
      kind: 'per-kanji',
    });
  });

  it('R36: a two-kanji word gets one reading per kanji', () => {
    expect(segmentWrittenForm('学生', 'がくせい', C)).toEqual({
      segments: [
        { text: '学', reading: 'がく', kanji: ['学'] },
        { text: '生', reading: 'せい', kanji: ['生'] },
      ],
      kind: 'per-kanji',
    });
  });

  it('R36: gemination is recognised (学校 → がっ + こう)', () => {
    expect(segmentWrittenForm('学校', 'がっこう', C).segments).toEqual([
      { text: '学', reading: 'がっ', kanji: ['学'] },
      { text: '校', reading: 'こう', kanji: ['校'] },
    ]);
    expect(segmentWrittenForm('一回', 'いっかい', C).kind).toBe('per-kanji');
  });

  it("R36: rendaku is recognised, and 々 takes the previous kanji's readings (時々 → とき + どき)", () => {
    expect(segmentWrittenForm('時々', 'ときどき', C)).toEqual({
      segments: [
        { text: '時', reading: 'とき', kanji: ['時'] },
        { text: '々', reading: 'どき', kanji: ['時'] },
      ],
      kind: 'per-kanji',
    });
    expect(segmentWrittenForm('日本茶', 'にほんちゃ', C).segments.map((s) => s.reading)).toEqual([
      'に',
      'ほん',
      'ちゃ',
    ]);
  });

  it('R36: a reading that cannot be split per kanji covers the whole run (今日)', () => {
    expect(segmentWrittenForm('今日', 'きょう', C)).toEqual({
      segments: [{ text: '今日', reading: 'きょう', kanji: ['今', '日'] }],
      kind: 'per-run',
    });
    // A partition that uses every kanji but leaves kana over is not complete.
    expect(segmentWrittenForm('学生', 'がくせいい', C)).toEqual({
      segments: [{ text: '学生', reading: 'がくせいい', kanji: ['学', '生'] }],
      kind: 'per-run',
    });
    // A kanji with no candidates makes the partition fail too; never throws.
    expect(segmentWrittenForm('学園', 'がくえん', C).segments).toEqual([
      { text: '学園', reading: 'がくえん', kanji: ['学', '園'] },
    ]);
  });

  it('R36: when the kana around the kanji do not match, one segment covers the whole word', () => {
    expect(segmentWrittenForm('食べる', 'たべた', C)).toEqual({
      segments: [{ text: '食べる', reading: 'たべた', kanji: ['食'] }],
      kind: 'whole-word',
    });
  });

  it('R36: katakana in the reading is matched to katakana in the written form and kept in the output', () => {
    expect(segmentWrittenForm('テレビ局', 'てれびきょく', C).segments).toEqual([
      { text: 'テレビ', kanji: [] },
      { text: '局', reading: 'きょく', kanji: ['局'] },
    ]);
    expect(segmentWrittenForm('缶ビール', 'カンビール', C).segments).toEqual([
      { text: '缶', reading: 'カン', kanji: ['缶'] },
      { text: 'ビール', kanji: [] },
    ]);
  });

  it('R34: decorations such as ～ and parentheses stay outside the kanji segments', () => {
    expect(segmentWrittenForm('～時間', '～じかん', C).segments).toEqual([
      { text: '～', kanji: [] },
      { text: '時', reading: 'じ', kanji: ['時'] },
      { text: '間', reading: 'かん', kanji: ['間'] },
    ]);
    expect(segmentWrittenForm('(お)茶', '(お)ちゃ', C).segments).toEqual([
      { text: '(お)', kanji: [] },
      { text: '茶', reading: 'ちゃ', kanji: ['茶'] },
    ]);
    // Regex characters in the written form are literals, not patterns.
    expect(segmentWrittenForm('茶.', 'ちゃx', C).kind).toBe('whole-word');
  });

  it('R36: the segments always spell the written form exactly', () => {
    const cases: [string, string][] = [
      ['すし', 'すし'],
      ['食べる', 'たべる'],
      ['食べる', 'たべた'],
      ['学生', 'がくせい'],
      ['学校', 'がっこう'],
      ['時々', 'ときどき'],
      ['今日', 'きょう'],
      ['テレビ局', 'てれびきょく'],
      ['缶ビール', 'カンビール'],
      ['～時間', '～じかん'],
      ['(お)茶', '(お)ちゃ'],
      ['日本茶', 'にほんちゃ'],
      ['生き生き', 'いきいき'],
      ['お茶を飲む', 'おちゃをのむ'],
      ['𠮟る', 'しかる'],
      ['学', ''],
    ];
    for (const [written, reading] of cases) {
      const { segments } = segmentWrittenForm(written, reading, C);
      expect(segments.map((s) => s.text).join('')).toBe(written);
      for (const s of segments) expect(s.reading !== undefined).toBe(s.kanji.length > 0);
    }
  });
});

describe('furiganaVisible', () => {
  const gaku: WrittenSegment = { text: '学', reading: 'がく', kanji: ['学'] };

  it('R36: furigana shows above a kanji that is not learned and disappears once it is learned', () => {
    expect(furiganaVisible(gaku, learnedSet())).toBe(true);
    expect(furiganaVisible(gaku, learnedSet('学'))).toBe(false);
    expect(furiganaVisible({ text: 'べる', kanji: [] }, learnedSet())).toBe(false);
  });

  it('R36: a whole-word reading shows as long as any of its kanji is not learned', () => {
    const kyou: WrittenSegment = { text: '今日', reading: 'きょう', kanji: ['今', '日'] };
    expect(furiganaVisible(kyou, learnedSet('今'))).toBe(true);
    expect(furiganaVisible(kyou, learnedSet('日', '今'))).toBe(false);
  });
});

describe('kanjiOfWritten and isKanjiChar', () => {
  it('R37: the kanji of a written form are listed once each, in order', () => {
    expect(kanjiOfWritten('学校学生')).toEqual(['学', '校', '生']);
    expect(kanjiOfWritten('日本語')).toEqual(['日', '本', '語']);
  });

  it('R37: 々 counts as the kanji before it, and kana, ～ and punctuation are ignored', () => {
    expect(kanjiOfWritten('時々')).toEqual(['時']);
    expect(kanjiOfWritten('々時')).toEqual(['時']);
    expect(kanjiOfWritten('～お茶、ＡＢC！')).toEqual(['茶']);
    expect(['々', '山', '㐀', '豈', '鿿'].map(isKanjiChar)).toEqual([true, true, true, true, true]);
    expect(['あ', 'ア', '～', 'A', '〇', '𠮟', ''].map(isKanjiChar)).toEqual([
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(foldKatakana('カタカナとひらがなヴヵヶ・ー')).toBe('かたかなとひらがなゔゕゖ・ー');
  });
});

describe('readingVariants', () => {
  it('R36: readingVariants lists rendaku and gemination forms without duplicates', () => {
    expect(readingVariants('か')).toEqual(['か', 'が']);
    expect(readingVariants('がく')).toEqual(['がく', 'がっ']);
    expect(readingVariants('いち')).toEqual(['いち', 'いっ']);
    expect(readingVariants('はつ')).toEqual(['はつ', 'ばつ', 'ぱつ', 'はっ', 'ばっ', 'ぱっ']);
    expect(readingVariants('つき')).toEqual(['つき', 'づき', 'ずき', 'つっ', 'づっ', 'ずっ']);
    expect(readingVariants('ちゃ')).toEqual(['ちゃ', 'ぢゃ', 'じゃ']);
    expect(readingVariants('ち')).toEqual(['ち', 'ぢ', 'じ']);
    expect(readingVariants('こう')).toEqual(['こう', 'ごう']);
    expect(readingVariants('')).toEqual([]);
  });
});
