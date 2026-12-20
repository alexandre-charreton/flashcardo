import { describe, expect, it } from 'vitest';
import { kanaItemById } from '../../../src/content/kana';
import { formatsFor, meaningText } from '../../../src/domain/formats';
import { kanjiItem, wordItem } from '../../support/make-items';

const nothingLearned = (): boolean => false;
const learned =
  (...chars: string[]) =>
  (k: string) =>
    chars.includes(k);

describe('formats', () => {
  it('R25: a kana is asked kana to rōmaji and rōmaji to kana', () => {
    const kana = kanaItemById('kana:か');
    if (!kana) throw new Error('kana table');
    expect(formatsFor(kana, nothingLearned)).toEqual(['kana-to-romaji', 'romaji-to-kana']);
  });

  it('R27: a kanji is asked kanji to meaning, meaning to kanji and kanji to reading', () => {
    expect(formatsFor(kanjiItem('山'), nothingLearned)).toEqual([
      'kanji-to-meaning',
      'meaning-to-kanji',
      'kanji-to-reading',
    ]);
    expect(formatsFor(kanjiItem('川', { on: [], kun: ['かわ'] }), nothingLearned)).toContain('kanji-to-reading');
    // 々 has no Genki reading: no reading format.
    expect(formatsFor(kanjiItem('々', { on: [], kun: [] }), nothingLearned)).toEqual([
      'kanji-to-meaning',
      'meaning-to-kanji',
    ]);
  });

  it('R19, R20: a word is asked word to meaning and meaning to word', () => {
    expect(formatsFor(wordItem('りんご', 'りんご'), nothingLearned)).toEqual(['word-to-meaning', 'meaning-to-word']);
  });

  it('R37: written form to reading needs every kanji of the word to be a learned Kanjis item', () => {
    const word = wordItem('山川', 'やまかわ');
    expect(formatsFor(word, learned('山'))).toEqual(['word-to-meaning', 'meaning-to-word']);
    expect(formatsFor(word, learned('山', '川'))).toEqual(['word-to-meaning', 'meaning-to-word', 'written-to-reading']);
    // Kana and ～ in the written form are ignored; 々 counts as the kanji before it (the item's kanji list).
    expect(formatsFor(wordItem('～山々', '～やまやま', { kanji: ['山'] }), learned('山'))).toContain(
      'written-to-reading',
    );
  });

  it('R37: a kana-only word and an expression without kanji never get written form to reading', () => {
    const everything = (): boolean => true;
    expect(formatsFor(wordItem('りんご', 'りんご'), everything)).not.toContain('written-to-reading');
    expect(formatsFor(wordItem('またね', 'またね', { subtype: 'expression' }), everything)).not.toContain(
      'written-to-reading',
    );
    // An expression with learned kanji does get it.
    expect(formatsFor(wordItem('山へどうぞ', 'やまへどうぞ', { subtype: 'expression' }), learned('山'))).toContain(
      'written-to-reading',
    );
  });

  it('R37: a word with a kanji Genki never teaches never gets written form to reading', () => {
    // A kanji outside Genki is never a learned Kanjis item, so the predicate is false for it.
    const genkiLearned = learned('山');
    expect(formatsFor(wordItem('山麓', 'さんろく'), genkiLearned)).not.toContain('written-to-reading');
  });

  it("R21: the reading format appears as soon as the word's last kanji is learned", () => {
    const word = wordItem('田山', 'たやま');
    const learnedNow = new Set(['田']);
    const predicate = (k: string): boolean => learnedNow.has(k);
    expect(formatsFor(word, predicate)).not.toContain('written-to-reading');
    learnedNow.add('山');
    expect(formatsFor(word, predicate)).toContain('written-to-reading');
  });

  it("R35: a verb's meaning shows (tr.) or (intr.), and kanji senses are joined with commas", () => {
    expect(meaningText(wordItem('あける', 'あける', { meanings: ['to open'], transitivity: 'tr' }))).toBe(
      'to open (tr.)',
    );
    expect(meaningText(wordItem('あく', 'あく', { meanings: ['to open', 'to be opened'], transitivity: 'intr' }))).toBe(
      'to open (intr.); to be opened (intr.)',
    );
    expect(meaningText(wordItem('りんご', 'りんご', { meanings: ['apple', 'apple tree'] }))).toBe('apple; apple tree');
    expect(meaningText(kanjiItem('川', { meanings: ['river', 'stream'] }))).toBe('river, stream');
  });
});
