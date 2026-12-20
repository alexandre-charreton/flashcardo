import { describe, expect, it } from 'vitest';
import { KANA_ITEMS, kanaItemById } from '../../../src/content/kana';
import { formatsFor, type QuestionFormat } from '../../../src/domain/formats';
import type { Item, LessonItem } from '../../../src/domain/items';
import { buildQuestion, type Face, type Question, type QuestionContext } from '../../../src/domain/questions';
import { seededRng } from '../../../src/domain/random';
import { faceText } from '../../support/faces';
import { kanjiItem, wordItem } from '../../support/make-items';

const SEEDS = Array.from({ length: 120 }, (_, i) => i + 1);

const KANJI = [
  kanjiItem('山', { on: ['さん'], kun: ['やま'], meanings: ['mountain'] }),
  kanjiItem('川', { on: ['せん'], kun: ['かわ'], meanings: ['river'] }),
  kanjiItem('田', { on: ['でん'], kun: ['た'], meanings: ['rice field'] }),
  kanjiItem('木', { on: ['もく'], kun: ['き'], meanings: ['tree'] }),
  kanjiItem('日', { on: ['にち'], kun: ['ひ'], meanings: ['day', 'sun'] }),
];
const WORDS = [
  wordItem('山川', 'やまかわ', { meanings: ['hills and streams'], hints: ['+ noun'] }),
  wordItem('あける', 'あける', { meanings: ['to open'], transitivity: 'tr' }),
  wordItem('あく', 'あく', { meanings: ['to open'], transitivity: 'intr' }),
  wordItem('田', 'た', { meanings: ['paddy'] }),
  wordItem('木', 'き', { meanings: ['wood'] }),
  wordItem('いぬ', 'いぬ', { meanings: ['dog'] }),
  wordItem('ねこ', 'ねこ', { meanings: ['cat'] }),
  // R32: a word listed in two lessons stays two items with different senses.
  wordItem('かみ', 'かみ', { lesson: 1, meanings: ['paper'] }),
  wordItem('かみ', 'かみ', { lesson: 2, meanings: ['hair'] }),
];
const allLearned = (): boolean => true;
const ctxOf = (items: readonly Item[], isKanjiLearned: (k: string) => boolean = allLearned): QuestionContext => ({
  categoryItems: items,
  isKanjiLearned,
});
const word = (written: string): LessonItem => {
  const found = WORDS.find((w) => w.written === written);
  if (!found) throw new Error(written);
  return found;
};
const build = (item: Item, items: readonly Item[], format?: QuestionFormat, seed = 1): Question => {
  const q = buildQuestion(item, ctxOf(items), seededRng(seed), format);
  if (!q) throw new Error(`no question for ${item.id}`);
  return q;
};
const correctFace = (q: Question): Face => (q.options[q.correctIndex] as { face: Face }).face;

describe('questions', () => {
  it('R50: a question has 4 options with exactly one correct, in random order', () => {
    const positions = new Set<number>();
    const sets: [readonly Item[], readonly Item[]][] = [
      [KANJI, KANJI],
      [WORDS, WORDS],
      [KANA_ITEMS.slice(0, 40), KANA_ITEMS],
    ];
    for (const seed of SEEDS) {
      for (const [targets, items] of sets) {
        for (const item of targets) {
          const q = buildQuestion(item, ctxOf(items), seededRng(seed));
          if (!q) throw new Error(`no question for ${item.id}`);
          expect(q.options).toHaveLength(4);
          expect(q.options.filter((o) => o.itemId === item.id)).toHaveLength(1);
          expect(q.options[q.correctIndex]?.itemId).toBe(item.id);
          expect(new Set(q.options.map((o) => faceText(o.face))).size).toBe(4);
          positions.add(q.correctIndex);
        }
      }
    }
    expect([...positions].sort()).toEqual([0, 1, 2, 3]);
  });

  it('R19: Japanese to meaning', () => {
    const q = build(KANJI[0] as Item, KANJI, 'kanji-to-meaning');
    expect(q.prompt).toEqual({ kind: 'kanji', text: '山' });
    expect(correctFace(q)).toEqual({ kind: 'meaning', text: 'mountain' });
    const w = build(word('いぬ'), WORDS, 'word-to-meaning');
    expect(w.prompt).toEqual({ kind: 'word', segments: word('いぬ').furigana, furigana: true });
    expect(correctFace(w)).toEqual({ kind: 'meaning', text: 'dog' });
    const k = build(kanaItemById('kana:か') as Item, KANA_ITEMS, 'kana-to-romaji');
    expect([k.prompt, correctFace(k)]).toEqual([
      { kind: 'kana', text: 'か' },
      { kind: 'romaji', text: 'ka' },
    ]);
  });

  it('R20: meaning to Japanese', () => {
    const q = build(KANJI[4] as Item, KANJI, 'meaning-to-kanji');
    expect(q.prompt).toEqual({ kind: 'meaning', text: 'day, sun' });
    expect(correctFace(q)).toEqual({ kind: 'kanji', text: '日' });
    const w = build(word('いぬ'), WORDS, 'meaning-to-word');
    expect(w.prompt).toEqual({ kind: 'meaning', text: 'dog' });
    expect(correctFace(w)).toEqual({ kind: 'word', segments: word('いぬ').furigana, furigana: true });
    const k = build(kanaItemById('kana:し') as Item, KANA_ITEMS, 'romaji-to-kana');
    expect([k.prompt, correctFace(k)]).toEqual([
      { kind: 'romaji', text: 'shi' },
      { kind: 'kana', text: 'し' },
    ]);
  });

  it('R21: kanji to reading', () => {
    const readings = new Set<string>();
    for (const seed of SEEDS) {
      const q = build(KANJI[0] as Item, KANJI, 'kanji-to-reading', seed);
      expect(q.prompt).toEqual({ kind: 'kanji', text: '山' });
      const face = correctFace(q);
      expect(face.kind).toBe('reading');
      readings.add(faceText(face));
    }
    expect([...readings].sort()).toEqual(['さん', 'やま']);
  });

  it('R37: written form to reading', () => {
    const q = build(word('山川'), WORDS, 'written-to-reading');
    expect(q.prompt).toEqual({ kind: 'word', segments: word('山川').furigana, furigana: false });
    expect(correctFace(q)).toEqual({ kind: 'reading', text: 'やまかわ' });
    expect(q.options.every((o) => o.face.kind === 'reading')).toBe(true);
    // A format that is not valid for the item now is refused.
    expect(
      buildQuestion(
        word('山川'),
        ctxOf(WORDS, () => false),
        seededRng(1),
        'written-to-reading',
      ),
    ).toBeNull();
  });

  it('R36: furigana is off only in the written form to reading prompt', () => {
    for (const seed of SEEDS) {
      for (const item of WORDS) {
        const q = build(item, WORDS, undefined, seed);
        const faces = [q.prompt, ...q.options.map((o) => o.face)];
        for (const face of faces) {
          if (face.kind !== 'word') continue;
          expect(face.furigana).toBe(!(q.format === 'written-to-reading' && face === q.prompt));
        }
      }
    }
  });

  it('R34: hints come with the question and never in an option', () => {
    for (const seed of SEEDS) {
      const q = build(word('山川'), WORDS, undefined, seed);
      expect(q.hints).toEqual(['+ noun']);
      expect(q.options.some((o) => faceText(o.face).includes('+ noun'))).toBe(false);
    }
    expect(build(KANJI[0] as Item, KANJI).hints).toEqual([]);
  });

  it('R35: verb options show (tr.) or (intr.)', () => {
    const q = build(word('あける'), WORDS, 'word-to-meaning');
    expect(correctFace(q)).toEqual({ kind: 'meaning', text: 'to open (tr.)' });
    // "to open (intr.)" is a different meaning, so あく may be offered as a wrong option.
    const texts = new Set<string>();
    for (const seed of SEEDS)
      for (const o of build(word('あける'), WORDS, 'word-to-meaning', seed).options) texts.add(faceText(o.face));
    expect(texts.has('to open (intr.)')).toBe(true);
  });

  it('R50: the format is chosen at random among the formats valid for the item', () => {
    for (const item of [KANJI[0] as Item, word('山川'), kanaItemById('kana:か') as Item]) {
      const items = item.category === 'kanji' ? KANJI : item.category === 'lesson' ? WORDS : KANA_ITEMS;
      const seen = new Set(SEEDS.map((seed) => build(item, items, undefined, seed).format));
      expect([...seen].sort()).toEqual([...formatsFor(item, allLearned)].sort());
    }
  });

  it('R50: with fewer than 3 valid wrong options the question has fewer options, and a format with none is not used', () => {
    const target = kanjiItem('山', { on: ['さん'], kun: [], meanings: ['mountain'] });
    const onlyOther = kanjiItem('三', { on: ['さん'], kun: [], meanings: ['three'] });
    // 三's only reading is a reading of 山, so kanji-to-reading has no valid wrong option.
    for (const seed of SEEDS) {
      const q = build(target, [target, onlyOther], undefined, seed);
      expect(q.format).not.toBe('kanji-to-reading');
      expect(q.options).toHaveLength(2);
    }
    expect(buildQuestion(target, ctxOf([target]), seededRng(1))).toBeNull();
  });

  it('R33: no option is ever also a right answer to the prompt', () => {
    for (const seed of SEEDS) {
      for (const item of WORDS) {
        const q = build(item, WORDS, undefined, seed);
        const target = item;
        for (const option of q.options) {
          if (option.itemId === item.id) continue;
          const other = WORDS.find((w) => w.id === option.itemId) as LessonItem;
          expect(other.written === target.written).toBe(false);
          expect(other.reading === target.reading).toBe(false);
          expect(
            other.meanings.some((m) => target.meanings.includes(m)) && other.transitivity === target.transitivity,
          ).toBe(false);
        }
      }
      for (const item of KANA_ITEMS.slice(0, 120)) {
        const q = build(item, KANA_ITEMS, undefined, seed);
        const romaji = (id: string) => (KANA_ITEMS.find((k) => k.id === id) as { romaji: string }).romaji;
        const wrongRomaji = q.options.filter((o) => o.itemId !== item.id).map((o) => romaji(o.itemId));
        expect(wrongRomaji).not.toContain(romaji(item.id));
      }
    }
  });
});
