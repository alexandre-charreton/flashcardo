import { describe, expect, it } from 'vitest';
import { KANA_ITEMS, kanaItemById } from '../../../src/content/kana';
import { pickDistractors } from '../../../src/domain/distractors';
import type { WordFormat } from '../../../src/domain/formats';
import type { Item, KanaItem } from '../../../src/domain/items';
import type { Face } from '../../../src/domain/questions';
import { seededRng } from '../../../src/domain/random';
import { faceText } from '../../support/faces';
import { grammarItem, kanjiItem, wordItem } from '../../support/make-items';
import { buildQuestion } from '../../../src/domain/questions';

const SEEDS = Array.from({ length: 150 }, (_, i) => i + 1);
const kana = (id: string): KanaItem => {
  const item = kanaItemById(id);
  if (!item) throw new Error(id);
  return item;
};
const byId = (items: readonly Item[]) => new Map(items.map((i) => [i.id, i]));

describe('distractors', () => {
  it('R50: wrong options come from the same subtype, nearest lessons first', () => {
    const target = wordItem('いぬ', 'いぬ', { lesson: 5, meanings: ['dog'] });
    const same = [
      wordItem('ねこ', 'ねこ', { lesson: 5, meanings: ['cat'] }),
      wordItem('とり', 'とり', { lesson: 5, meanings: ['bird'] }),
    ];
    const near = [
      wordItem('うま', 'うま', { lesson: 4, meanings: ['horse'] }),
      wordItem('うし', 'うし', { lesson: 6, meanings: ['cow'] }),
    ];
    const far = [
      wordItem('さる', 'さる', { lesson: 8, meanings: ['monkey'] }),
      wordItem('かめ', 'かめ', { lesson: 2, meanings: ['turtle'] }),
    ];
    const expression = wordItem('どうぞ', 'どうぞ', { lesson: 5, subtype: 'expression', meanings: ['please'] });
    const items = [target, ...same, ...near, ...far, expression];
    const lessonOf = byId(items);
    const seenNear = new Set<string>();
    for (const seed of SEEDS) {
      const picked = pickDistractors(
        target,
        'word-to-meaning',
        { kind: 'meaning', text: 'dog' },
        items,
        seededRng(seed),
      );
      expect(picked).toHaveLength(3);
      const ids = picked.map((d) => d.itemId);
      expect(ids).toEqual(expect.arrayContaining(same.map((i) => i.id)));
      const third = ids.find((id) => !same.some((i) => i.id === id));
      expect(near.map((i) => i.id)).toContain(third);
      seenNear.add(third ?? '');
      expect(ids.every((id) => lessonOf.get(id)?.subtype === 'vocab')).toBe(true);
    }
    expect(seenNear.size).toBe(2);
  });

  it('R25: kana wrong options come from the same script, basic and extended katakana together', () => {
    const hiragana = kana('kana:か');
    const extended = kana('kana:ウィ');
    const scriptOf = byId(KANA_ITEMS);
    const groups = new Set<string>();
    for (const seed of SEEDS) {
      const h = pickDistractors(
        hiragana,
        'kana-to-romaji',
        { kind: 'romaji', text: 'ka' },
        KANA_ITEMS,
        seededRng(seed),
      );
      expect(h.every((d) => (scriptOf.get(d.itemId) as KanaItem).subtype === 'hiragana')).toBe(true);
      const k = pickDistractors(
        extended,
        'romaji-to-kana',
        { kind: 'kana', text: 'ウィ' },
        KANA_ITEMS,
        seededRng(seed),
      );
      expect(k).toHaveLength(3);
      for (const d of k) {
        const item = scriptOf.get(d.itemId) as KanaItem;
        expect(item.subtype).toBe('katakana');
        groups.add(item.group);
      }
    }
    expect(groups.has('extended')).toBe(true);
    expect(groups.has('basic')).toBe(true);
  });

  it('R33: a wrong option never has the same written form, reading or meaning as the correct answer', () => {
    const target = wordItem('橋', 'はし', { meanings: ['bridge'] });
    const sameReading = wordItem('箸', 'はし', { meanings: ['chopsticks'] });
    const sameWritten = wordItem('橋', 'きょう', { meanings: ['span'] });
    const sameMeaning = wordItem('かけはし', 'かけはし', { meanings: ['rope', 'Bridge '] });
    const fine = [
      wordItem('みち', 'みち', { meanings: ['road'] }),
      wordItem('かわ', 'かわ', { meanings: ['river'] }),
      wordItem('やま', 'やま', { meanings: ['mountain'] }),
      wordItem('まち', 'まち', { meanings: ['town'] }),
    ];
    const items = [target, sameReading, sameWritten, sameMeaning, ...fine];
    const banned = new Set([sameReading.id, sameWritten.id, sameMeaning.id]);
    const correct: Record<string, Face> = {
      'word-to-meaning': { kind: 'meaning', text: 'bridge' },
      'meaning-to-word': { kind: 'word', segments: target.furigana, furigana: true },
      'written-to-reading': { kind: 'reading', text: 'はし' },
    };
    for (const seed of SEEDS) {
      for (const format of ['word-to-meaning', 'meaning-to-word', 'written-to-reading'] as const) {
        const picked = pickDistractors(target, format, correct[format] as Face, items, seededRng(seed));
        expect(picked).toHaveLength(3);
        expect(picked.filter((d) => banned.has(d.itemId))).toEqual([]);
      }
    }
  });

  it('R33, R35: a verb marked (tr.) and an unmarked word with the same meaning are never both offered', () => {
    const target = wordItem('あける', 'あける', { meanings: ['to open'], transitivity: 'tr' });
    const unmarked = wordItem('ひらく', 'ひらく', { meanings: ['to open'] });
    const intransitive = wordItem('あく', 'あく', { meanings: ['to open'], transitivity: 'intr' });
    const fine = [
      wordItem('しめる', 'しめる', { meanings: ['to close'], transitivity: 'tr' }),
      wordItem('みる', 'みる', { meanings: ['to see'] }),
      wordItem('いく', 'いく', { meanings: ['to go'] }),
    ];
    const items = [target, unmarked, intransitive, ...fine];
    const seenIntransitive = new Set<boolean>();
    for (const seed of SEEDS) {
      for (const [format, correct] of [
        ['word-to-meaning', { kind: 'meaning', text: 'to open (tr.)' }],
        ['meaning-to-word', { kind: 'word', segments: target.furigana, furigana: true }],
      ] as const) {
        const ids = pickDistractors(target, format, correct, items, seededRng(seed)).map((d) => d.itemId);
        expect(ids).not.toContain(unmarked.id);
        seenIntransitive.add(ids.includes(intransitive.id));
      }
      // The unmarked word as the target: neither verb may be offered.
      const ids = pickDistractors(
        unmarked,
        'word-to-meaning',
        { kind: 'meaning', text: 'to open' },
        items,
        seededRng(seed),
      );
      expect(ids.map((d) => d.itemId)).not.toContain(target.id);
      expect(ids.map((d) => d.itemId)).not.toContain(intransitive.id);
    }
    // (tr.) and (intr.) are different meanings (R35), so the intransitive verb stays a valid wrong option.
    expect(seenIntransitive.has(true)).toBe(true);
  });

  it('R33: for the prompt ji, じ and ぢ are never both offered', () => {
    for (const seed of SEEDS) {
      for (const [id, romaji, twin] of [
        ['kana:じ', 'ji', 'kana:ぢ'],
        ['kana:ぢ', 'ji', 'kana:じ'],
        ['kana:ず', 'zu', 'kana:づ'],
        ['kana:ジ', 'ji', 'kana:ヂ'],
      ] as const) {
        const target = kana(id);
        const toKana = pickDistractors(
          target,
          'romaji-to-kana',
          { kind: 'kana', text: target.kana },
          KANA_ITEMS,
          seededRng(seed),
        );
        expect(toKana.map((d) => d.itemId)).not.toContain(twin);
        const toRomaji = pickDistractors(
          target,
          'kana-to-romaji',
          { kind: 'romaji', text: romaji },
          KANA_ITEMS,
          seededRng(seed),
        );
        expect(toRomaji.map((d) => faceText(d.face))).not.toContain(romaji);
        expect(new Set(toRomaji.map((d) => faceText(d.face))).size).toBe(3);
      }
    }
  });

  it('R27: kanji reading wrong options are readings of other kanji and never a reading of the prompt kanji', () => {
    const target = kanjiItem('山', { on: ['さん'], kun: ['やま'] });
    const others = [
      kanjiItem('三', { on: ['さん'], kun: ['み'] }),
      kanjiItem('川', { on: ['せん'], kun: ['かわ'] }),
      kanjiItem('一', { on: ['さん'], kun: [] }),
      kanjiItem('田', { on: ['でん'], kun: ['た'] }),
      kanjiItem('木', { on: ['もく'], kun: ['き'] }),
    ];
    const items = [target, ...others];
    const readingsOf = new Map(items.map((k) => [k.id, [...k.on, ...k.kun]]));
    for (const seed of SEEDS) {
      const picked = pickDistractors(
        target,
        'kanji-to-reading',
        { kind: 'reading', text: 'やま' },
        items,
        seededRng(seed),
      );
      expect(picked).toHaveLength(3);
      for (const d of picked) {
        expect(['さん', 'やま']).not.toContain(faceText(d.face));
        expect(readingsOf.get(d.itemId)).toContain(faceText(d.face));
        expect(d.itemId).not.toBe('kanji:一');
      }
    }
  });

  it('R27: a valid reading of the prompt kanji that Genki does not teach is never a wrong option', () => {
    const target = kanjiItem('山', { on: ['さん'], kun: ['やま'], alsoRead: ['せん', 'むれ'] });
    const items = [
      target,
      kanjiItem('川', { on: ['せん'], kun: ['かわ'] }),
      kanjiItem('群', { on: ['せん'], kun: ['むれ'] }),
      kanjiItem('田', { on: ['でん'], kun: ['た'] }),
      kanjiItem('木', { on: ['もく'], kun: ['き'] }),
      // Another kanji's own extra readings are never shown either: Genki does not teach them.
      kanjiItem('石', { on: ['せき'], kun: [], alsoRead: ['こく'] }),
    ];
    for (const seed of SEEDS) {
      const picked = pickDistractors(
        target,
        'kanji-to-reading',
        { kind: 'reading', text: 'やま' },
        items,
        seededRng(seed),
      );
      expect(picked).toHaveLength(3);
      for (const d of picked) expect(['せん', 'むれ', 'さん', 'やま', 'こく']).not.toContain(faceText(d.face));
    }
  });

  it('R50: word questions never take a grammar item as a wrong option', () => {
    const target = wordItem('いぬ', 'いぬ', { lesson: 5, meanings: ['dog'] });
    const words = [
      wordItem('ねこ', 'ねこ', { lesson: 5, meanings: ['cat'] }),
      wordItem('とり', 'とり', { lesson: 4, meanings: ['bird'] }),
      wordItem('うま', 'うま', { lesson: 6, meanings: ['horse'] }),
    ];
    const grammar = [grammarItem('grammar-1'), grammarItem('grammar-2'), grammarItem('grammar-3')];
    const items = [target, ...grammar, ...words];
    const formats: WordFormat[] = ['word-to-meaning', 'meaning-to-word'];
    for (const seed of SEEDS) {
      for (const format of formats) {
        const question = buildQuestion(
          target,
          { categoryItems: items, isKanjiLearned: () => false },
          seededRng(seed),
          format,
        );
        expect(question?.options.map((o) => o.itemId).sort()).toEqual([target.id, ...words.map((w) => w.id)].sort());
      }
    }
    // A grammar item gets its own question: its cue's options, never a word as a wrong option (ADR-021 §1).
    const own = buildQuestion(grammar[0] as Item, { categoryItems: items, isKanjiLearned: () => false }, seededRng(1));
    expect(own?.format).toBe('grammar-cue');
    expect(own?.options.every((o) => o.itemId === grammar[0]?.id)).toBe(true);
    expect(
      buildQuestion(
        grammar[0] as Item,
        { categoryItems: items, isKanjiLearned: () => false },
        seededRng(1),
        'word-to-meaning',
      ),
    ).toBeNull();
  });

  it('R50: wrong options are never duplicated', () => {
    const target = wordItem('いぬ', 'いぬ', { meanings: ['dog'] });
    const twins = [
      wordItem('ねこ', 'ねこ', { meanings: ['pet'] }),
      wordItem('ペット', 'ぺっと', { meanings: ['pet'] }),
    ];
    const items = [
      target,
      ...twins,
      wordItem('うま', 'うま', { meanings: ['horse'] }),
      wordItem('うし', 'うし', { meanings: ['cow'] }),
    ];
    for (const seed of SEEDS) {
      const texts = pickDistractors(
        target,
        'word-to-meaning',
        { kind: 'meaning', text: 'dog' },
        items,
        seededRng(seed),
      ).map((d) => faceText(d.face));
      expect(new Set(texts).size).toBe(texts.length);
      expect(texts.filter((t) => t === 'pet')).toHaveLength(1);
    }
  });

  it('R50: kanji meaning options never share a sense with the answer', () => {
    const target = kanjiItem('川', { meanings: ['river', 'stream'] });
    const items: Item[] = [
      target,
      kanjiItem('流', { meanings: ['Stream', 'flow'] }),
      kanjiItem('山', { meanings: ['mountain'] }),
      kanjiItem('田', { meanings: ['rice field'] }),
      kanjiItem('木', { meanings: ['tree'] }),
    ];
    const formats: WordFormat[] = ['kanji-to-meaning', 'meaning-to-kanji'];
    for (const seed of SEEDS) {
      for (const format of formats) {
        const correct: Face =
          format === 'kanji-to-meaning' ? { kind: 'meaning', text: 'river, stream' } : { kind: 'kanji', text: '川' };
        const ids = pickDistractors(target, format, correct, items, seededRng(seed)).map((d) => d.itemId);
        expect(ids).not.toContain('kanji:流');
        expect(ids).toHaveLength(3);
      }
    }
  });
});
