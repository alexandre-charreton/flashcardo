import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import { kanaChart } from '../../../src/ui/kanaGrids';

const VOWELS5 = ['a', 'i', 'u', 'e', 'o'];
const VOWELS3 = ['a', 'u', 'o'];
const romajiRows = (title: string, script = 'Hiragana') =>
  kanaChart()
    .find((g) => g.script === script && g.title === title)
    ?.rows.map((row) => row.map((cell) => cell?.romaji ?? '').join(' '));

describe('kana chart', () => {
  it('R25: the chart shows each of the 228 kana once', () => {
    const ids = kanaChart().flatMap((g) => g.rows.flat().flatMap((cell) => (cell ? [cell.id] : [])));
    expect(ids).toHaveLength(228);
    expect([...ids].sort()).toEqual(KANA_ITEMS.map((k) => k.id).sort());
  });

  it('R25: grids come hiragana then katakana, basic, voiced, combined, then the extended katakana', () => {
    expect(kanaChart().map((g) => `${g.script} ${g.title}`)).toEqual([
      'Hiragana Basic',
      'Hiragana Voiced',
      'Hiragana Combined',
      'Katakana Basic',
      'Katakana Voiced',
      'Katakana Combined',
      'Katakana Extended',
    ]);
    for (const grid of kanaChart()) {
      for (const row of grid.rows) {
        expect(row).toHaveLength(grid.columns);
        for (const cell of row) if (cell) expect(cell.subtype).toBe(grid.script.toLowerCase());
      }
    }
  });

  it('R25: one row per consonant, one column per vowel (a i u e o; combined: ya yu yo)', () => {
    expect(romajiRows('Basic')).toEqual([
      'a i u e o',
      'ka ki ku ke ko',
      'sa shi su se so',
      'ta chi tsu te to',
      'na ni nu ne no',
      'ha hi fu he ho',
      'ma mi mu me mo',
      'ya  yu  yo',
      'ra ri ru re ro',
      'wa    o',
      'n    ',
    ]);
    expect(romajiRows('Basic', 'Katakana')).toEqual(romajiRows('Basic'));
    expect(romajiRows('Combined')?.[0]).toBe('kya kyu kyo');
    // Every kana sits in the column of its vowel (ん, the only kana without one, starts its row).
    for (const grid of kanaChart()) {
      const vowels = grid.columns === 5 ? VOWELS5 : VOWELS3;
      for (const row of grid.rows) {
        row.forEach((cell, column) => {
          if (cell && cell.romaji !== 'n') expect(cell.romaji.at(-1)).toBe(vowels[column]);
        });
      }
    }
    expect(romajiRows('Extended', 'Katakana')?.[0]).toBe(' wi  we wo');
  });
});
