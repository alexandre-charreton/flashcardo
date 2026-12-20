/** Grammar questions (R30, ADR-021 §1–§4). Synthetic items only (R24). */
import { describe, expect, it } from 'vitest';
import { formatsFor } from '../../../src/domain/formats';
import type { GrammarItem } from '../../../src/domain/items';
import { lastCueOf, projectProgress, scoreOf } from '../../../src/domain/progress';
import { buildQuestion, type QuestionContext } from '../../../src/domain/questions';
import { seededRng } from '../../../src/domain/random';
import { INITIAL_SCORE } from '../../../src/domain/score';
import { EventLog } from '../../support/make-events';
import { grammarItem, wordItem } from '../../support/make-items';

const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

const PAGE: GrammarItem = grammarItem('grammar-1', {
  instruction: ['Choose the polite form.', { t: 'table', c: [{ t: 'tr', c: [{ t: 'td', c: ['みる'] }] }] }],
  images: { 'cat.png': 'data:image/png;base64,AAAA' },
  cues: [
    { prompt: ['みる'], options: [['みます'], ['みるます'], ['ごらんになります'], ['みいます']], correct: [0, 2] },
    { prompt: [{ t: 'img', file: 'cat.png', alt: 'a cat' }], options: [['ねこ'], ['いぬ'], ['とり']], correct: [1] },
    { prompt: ['たべる'], options: [['たべます'], ['たべるます']], correct: [0] },
  ],
});

const ctx = (lastCue?: number, items: readonly GrammarItem[] = [PAGE]): QuestionContext => ({
  categoryItems: items,
  isKanjiLearned: () => false,
  lastCueOf: (id) => (id === PAGE.id ? lastCue : undefined),
});

describe('grammar questions', () => {
  it('R30: a grammar question shows the instruction, one cue and its authored options', () => {
    expect(formatsFor(PAGE, () => true)).toEqual(['grammar-cue']);
    const orders = new Set<string>();
    for (const seed of SEEDS) {
      const question = buildQuestion(PAGE, ctx(), seededRng(seed));
      if (question === null) throw new Error('no grammar question');
      const cue = PAGE.cues[question.cue ?? -1];
      if (cue === undefined) throw new Error('no cue');
      expect(question).toMatchObject({
        itemId: PAGE.id,
        format: 'grammar-cue',
        instruction: PAGE.instruction,
        images: PAGE.images,
        hints: [],
        prompt: { kind: 'rich', nodes: cue.prompt },
      });
      // Every authored option once, shuffled, each a rich face of this item; no generated wrong option (R50 exception).
      const shown = question.options.map((o) => JSON.stringify(o.face));
      expect([...shown].sort()).toEqual(cue.options.map((nodes) => JSON.stringify({ kind: 'rich', nodes })).sort());
      expect(question.options.every((o) => o.itemId === PAGE.id)).toBe(true);
      // Every option marked correct is right; correctIndex is the first of them.
      const right = cue.correct.map((n) => JSON.stringify({ kind: 'rich', nodes: cue.options[n] }));
      expect(question.correctIndexes.map((i) => shown[i]).sort()).toEqual([...right].sort());
      expect(question.correctIndex).toBe(Math.min(...question.correctIndexes));
      if (question.cue === 0) orders.add(shown.join('|'));
    }
    expect(orders.size).toBeGreaterThan(1);
    // A word question has one right option.
    const word = wordItem('ねこ', 'ねこ', { meanings: ['cat'] });
    const others = ['いぬ', 'とり', 'うま'].map((w, i) => wordItem(w, w, { meanings: [`animal ${String(i)}`] }));
    const wordQuestion = buildQuestion(
      word,
      { categoryItems: [word, ...others], isKanjiLearned: () => false },
      seededRng(1),
    );
    expect(wordQuestion?.correctIndexes).toEqual([wordQuestion?.correctIndex]);
    expect(wordQuestion?.cue).toBeUndefined();
  });

  it('R30: the cue is never the one of the previous question on this item when the page has several', () => {
    for (const last of [0, 1, 2]) {
      const seen = new Set<number>();
      for (const seed of SEEDS) seen.add(buildQuestion(PAGE, ctx(last), seededRng(seed))?.cue ?? -1);
      expect([...seen].sort()).toEqual([0, 1, 2].filter((c) => c !== last));
    }
    const first = new Set(SEEDS.map((seed) => buildQuestion(PAGE, ctx(), seededRng(seed))?.cue));
    expect([...first].sort()).toEqual([0, 1, 2]);
    // One cue: always cue 0, even right after it.
    const single = grammarItem('grammar-2');
    expect(buildQuestion(single, { ...ctx(0), lastCueOf: () => 0 }, seededRng(3))?.cue).toBe(0);
    // A previous cue the page no longer has (a rebuilt pack) does not block any cue.
    const gone = new Set(SEEDS.map((seed) => buildQuestion(PAGE, ctx(9), seededRng(seed))?.cue));
    expect([...gone].sort()).toEqual([0, 1, 2]);
  });

  it('R30: the previous cue is read from the log, across sessions', () => {
    const log = new EventLog();
    expect(lastCueOf(projectProgress(log.events), PAGE.id)).toBeUndefined();
    const first = log.start('lesson', 'revise');
    log.answer(first, PAGE.id, 'correct', 2);
    const second = log.start('lesson', 'quiz');
    log.answer(second, PAGE.id, 'wrong', 0);
    expect(lastCueOf(projectProgress(log.events), PAGE.id)).toBe(0);
    // An answer without a cue (written before Phase 7) keeps the last one known.
    log.answer(second, PAGE.id, 'correct');
    expect(lastCueOf(projectProgress(log.events), PAGE.id)).toBe(0);
    // An answer of an unknown session cannot be placed and does not count.
    log.answer('unknown', PAGE.id, 'correct', 1);
    expect(lastCueOf(projectProgress(log.events), PAGE.id)).toBe(0);
  });

  it('R13: a grammar answer scores like any other item', () => {
    const log = new EventLog();
    const word = wordItem('ねこ', 'ねこ');
    const quiz = log.start('lesson', 'quiz');
    log.answer(quiz, PAGE.id, 'correct', 0).answer(quiz, word.id, 'correct');
    log.answer(quiz, PAGE.id, 'correct', 1).answer(quiz, word.id, 'correct');
    log.answer(quiz, PAGE.id, 'correct', 2).answer(quiz, word.id, 'correct');
    log.answer(quiz, PAGE.id, 'wrong', 0).answer(quiz, word.id, 'wrong');
    const progress = projectProgress(log.events);
    expect(scoreOf(progress, PAGE.id)).toBe(scoreOf(progress, word.id));
    expect(scoreOf(progress, PAGE.id)).toBe(INITIAL_SCORE + 1);
  });
});
