import { describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { Item } from '../../../src/domain/items';
import { matchesSearch, rowText, stateText } from '../../../src/ui/scores/scoreRows';
import { makeSyntheticPack } from '../../support/make-pack';

const PACK = makeSyntheticPack();
const ALL: readonly Item[] = [...KANA_ITEMS, ...PACK.kanji, ...PACK.lessons];
const found = (query: string): string[] => ALL.filter((i) => matchesSearch(i, query)).map((i) => rowText(i).jp);
const item = (id: string): Item => {
  const one = ALL.find((i) => i.id === id);
  if (!one) throw new Error(id);
  return one;
};

describe('scoreRows', () => {
  it('R53, R4: the state of an item is its score, "known" from 8 on, or "Not learned"', () => {
    expect(stateText(false, 0)).toBe('Not learned');
    expect(stateText(true, 0)).toBe('Score 0');
    expect(stateText(true, 7)).toBe('Score 7');
    expect(stateText(true, 8)).toBe('Score 8, known');
  });

  it('R53: a row names a kana, a kanji, a word and a grammar page', () => {
    expect(rowText(item('kana:あ'))).toEqual({ jp: 'あ', reading: '', text: 'a' });
    expect(rowText(item('kanji:川'))).toEqual({ jp: '川', reading: 'せん、かわ', text: 'river, stream' });
    expect(rowText(item('lesson:deck:1001'))).toMatchObject({ jp: '山川', reading: 'やまかわ' });
    // A word written in kana does not say its reading twice.
    expect(rowText(item('lesson:deck:1000'))).toMatchObject({ jp: 'りんご', reading: '' });
    // The book page tells apart the exercises that share a title.
    const grammar = item('lesson:gr:4-grammar-1');
    if (grammar.category !== 'lesson' || grammar.subtype !== 'grammar') throw new Error('not a grammar item');
    expect(rowText(grammar)).toEqual({ jp: grammar.title, reading: '', text: `grammar, ${grammar.ref}` });
  });

  it('R53: a search finds items by kana, rōmaji, kanji, reading or meaning', () => {
    expect(found('かわ')).toEqual(expect.arrayContaining(['川', '山川']));
    expect(found('RIVER')).toContain('川');
    expect(new Set(found('田'))).toEqual(new Set(['田'])); // the kanji and the word
    expect(found('kya')).toEqual(['きゃ', 'キャ']);
    // Every word of the search must be there; spaces around it do not matter.
    expect(found('  river stream ')).toContain('川');
    expect(found('river rice')).toEqual([]);
    expect(found('')).toHaveLength(ALL.length);
  });
});
