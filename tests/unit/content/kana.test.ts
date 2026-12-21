import { describe, expect, it } from 'vitest';
import { KANA_ITEMS, kanaItemById, toKatakana } from '../../../src/content/kana';
import type { KanaItem } from '../../../src/domain/items';

function select(subtype: KanaItem['subtype'], group?: KanaItem['group']): KanaItem[] {
  return KANA_ITEMS.filter((item) => item.subtype === subtype && (group === undefined || item.group === group));
}

function romajiOf(kana: string): string | undefined {
  return KANA_ITEMS.find((item) => item.kana === kana)?.romaji;
}

const BASIC_SEQUENCE = [
  ['あ', 'a'],
  ['い', 'i'],
  ['う', 'u'],
  ['え', 'e'],
  ['お', 'o'],
  ['か', 'ka'],
  ['き', 'ki'],
  ['く', 'ku'],
  ['け', 'ke'],
  ['こ', 'ko'],
  ['さ', 'sa'],
  ['し', 'shi'],
  ['す', 'su'],
  ['せ', 'se'],
  ['そ', 'so'],
  ['た', 'ta'],
  ['ち', 'chi'],
  ['つ', 'tsu'],
  ['て', 'te'],
  ['と', 'to'],
  ['な', 'na'],
  ['に', 'ni'],
  ['ぬ', 'nu'],
  ['ね', 'ne'],
  ['の', 'no'],
  ['は', 'ha'],
  ['ひ', 'hi'],
  ['ふ', 'fu'],
  ['へ', 'he'],
  ['ほ', 'ho'],
  ['ま', 'ma'],
  ['み', 'mi'],
  ['む', 'mu'],
  ['め', 'me'],
  ['も', 'mo'],
  ['や', 'ya'],
  ['ゆ', 'yu'],
  ['よ', 'yo'],
  ['ら', 'ra'],
  ['り', 'ri'],
  ['る', 'ru'],
  ['れ', 're'],
  ['ろ', 'ro'],
  ['わ', 'wa'],
  ['を', 'o'],
  ['ん', 'n'],
];

const EXTENDED_SEQUENCE = [
  ['ウィ', 'wi'],
  ['ウェ', 'we'],
  ['ウォ', 'wo'],
  ['ヴァ', 'va'],
  ['ヴィ', 'vi'],
  ['ヴ', 'vu'],
  ['ヴェ', 've'],
  ['ヴォ', 'vo'],
  ['シェ', 'she'],
  ['ジェ', 'je'],
  ['チェ', 'che'],
  ['ティ', 'ti'],
  ['ディ', 'di'],
  ['トゥ', 'tu'],
  ['ドゥ', 'du'],
  ['デュ', 'dyu'],
  ['ファ', 'fa'],
  ['フィ', 'fi'],
  ['フェ', 'fe'],
  ['フォ', 'fo'],
];

function pairs(items: readonly KanaItem[]): string[][] {
  return items.map((item) => [item.kana, item.romaji]);
}

describe('built-in kana table', () => {
  it('R5, R25: the table has 228 items: 104 hiragana, 104 katakana and 20 extended katakana', () => {
    expect(KANA_ITEMS).toHaveLength(228);
    expect(select('hiragana')).toHaveLength(104);
    expect(select('katakana').filter((item) => item.group !== 'extended')).toHaveLength(104);
    expect(select('katakana', 'extended')).toHaveLength(20);
    expect(KANA_ITEMS.every((item) => item.category === 'kana')).toBe(true);
    expect(Object.isFrozen(KANA_ITEMS)).toBe(true);
    expect(KANA_ITEMS.every((item) => Object.isFrozen(item))).toBe(true);
  });

  it('R25: hiragana has 46 basic, 25 voiced and 33 combined kana in chart order', () => {
    const basic = select('hiragana', 'basic');
    const voiced = select('hiragana', 'voiced');
    const combined = select('hiragana', 'combined');
    expect(basic).toHaveLength(46);
    expect(voiced).toHaveLength(25);
    expect(combined).toHaveLength(33);

    expect(pairs(basic)).toEqual(BASIC_SEQUENCE);
    expect([voiced[0]?.kana, voiced.at(-1)?.kana]).toEqual(['が', 'ぽ']);
    expect([combined[0]?.kana, combined.at(-1)?.kana]).toEqual(['きゃ', 'ぴょ']);

    // Groups follow each other: basic → voiced → combined, at the start of the table.
    expect(select('hiragana')).toEqual([...basic, ...voiced, ...combined]);
    expect(KANA_ITEMS.slice(0, 104)).toEqual([...basic, ...voiced, ...combined]);

    // Combined rows in chart order: k s t n h m r, then g z b p.
    const rows = combined.filter((_, index) => index % 3 === 0).map((item) => item.romaji);
    expect(rows).toEqual(['kya', 'sha', 'cha', 'nya', 'hya', 'mya', 'rya', 'gya', 'ja', 'bya', 'pya']);
  });

  it('R25: combined kana exclude ぢゃ, ぢゅ and ぢょ', () => {
    const kana = KANA_ITEMS.map((item) => item.kana);
    for (const excluded of ['ぢゃ', 'ぢゅ', 'ぢょ', 'ヂャ', 'ヂュ', 'ヂョ']) expect(kana).not.toContain(excluded);
  });

  it('R25: rōmaji is Genki Hepburn (shi, chi, tsu, fu, ji for じ and ぢ, zu for ず and づ, o for を, n for ん)', () => {
    const expected: Record<string, string> = {
      し: 'shi',
      ち: 'chi',
      つ: 'tsu',
      ふ: 'fu',
      じ: 'ji',
      ぢ: 'ji',
      ず: 'zu',
      づ: 'zu',
      を: 'o',
      ん: 'n',
      シ: 'shi',
      チ: 'chi',
      ツ: 'tsu',
      フ: 'fu',
      ジ: 'ji',
      ヂ: 'ji',
      ズ: 'zu',
      ヅ: 'zu',
      ヲ: 'o',
      ン: 'n',
      じゃ: 'ja',
      しゃ: 'sha',
      ちょ: 'cho',
    };
    for (const [kana, romaji] of Object.entries(expected)) expect(romajiOf(kana), kana).toBe(romaji);
  });

  it('R25: katakana repeats the 104 hiragana sounds in the same order with the same rōmaji', () => {
    const hiragana = KANA_ITEMS.slice(0, 104);
    const katakana = KANA_ITEMS.slice(104, 208);
    expect(katakana.every((item) => item.subtype === 'katakana')).toBe(true);
    katakana.forEach((item, index) => {
      const source = hiragana[index];
      expect(source).toBeDefined();
      if (source === undefined) return;
      expect(item.kana).toBe(toKatakana(source.kana));
      expect(item.romaji).toBe(source.romaji);
      expect(item.group).toBe(source.group);
    });
    expect([katakana[0]?.kana, katakana[45]?.kana, katakana[103]?.kana]).toEqual(['ア', 'ン', 'ピョ']);
  });

  it('R25: toKatakana shifts hiragana by 0x60 and leaves other characters unchanged', () => {
    expect(toKatakana('ぁあきゃゖ')).toBe('ァアキャヶ');
    expect(toKatakana('ア-a\u{1F600}')).toBe('ア-a\u{1F600}');
    expect(toKatakana('')).toBe('');
  });

  it('R25: extended katakana come last in the listed order', () => {
    const extended = KANA_ITEMS.slice(208);
    expect(extended.every((item) => item.subtype === 'katakana' && item.group === 'extended')).toBe(true);
    expect(pairs(extended)).toEqual(EXTENDED_SEQUENCE);
  });

  it('R25: Kanas items have no lesson, unique ids and orders 0 to 227', () => {
    expect(KANA_ITEMS.every((item) => item.lesson === null)).toBe(true);
    expect(KANA_ITEMS.map((item) => item.order)).toEqual(Array.from({ length: 228 }, (_, index) => index));
    expect(KANA_ITEMS.every((item) => item.id === `kana:${item.kana}`)).toBe(true);
    expect(new Set(KANA_ITEMS.map((item) => item.id)).size).toBe(228);
  });

  it('R25: kanaItemById finds every item and returns undefined for unknown ids', () => {
    for (const item of KANA_ITEMS) expect(kanaItemById(item.id)).toBe(item);
    expect(kanaItemById('kana:ぢゃ')).toBeUndefined();
    expect(kanaItemById('kanji:あ')).toBeUndefined();
    expect(kanaItemById('')).toBeUndefined();
  });
});
