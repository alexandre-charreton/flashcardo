import { describe, expect, it } from 'vitest';
import type { QuestionFormat } from '../../../src/domain/formats';
import { CORRECT_FEEDBACK_MS } from '../../../src/domain/timer';
import { autoAdvanceMs, instructionOf, outcomeOf } from '../../../src/ui/study/feedback';
import { KANA_QUESTION, question, rich, romaji, kana } from '../../support/questions';

describe('feedback', () => {
  it('R47: the outcome is correct, wrong, or a time-out when nothing was chosen', () => {
    expect(outcomeOf(KANA_QUESTION, 0)).toBe('correct');
    expect(outcomeOf(KANA_QUESTION, 2)).toBe('wrong');
    expect(outcomeOf(KANA_QUESTION, null)).toBe('timeout');
    const second = question('romaji-to-kana', romaji('ka'), [kana('さ'), kana('か')], { correctIndex: 1 });
    expect(outcomeOf(second, 1)).toBe('correct');
    expect(outcomeOf(second, 0)).toBe('wrong');
  });

  it('R30: on a grammar cue with several right options, any of them is a correct answer', () => {
    const cue = question('grammar-cue', rich('みる'), [rich('みます'), rich('みるます'), rich('ごらんになります')], {
      correctIndexes: [0, 2],
    });
    expect(outcomeOf(cue, 0)).toBe('correct');
    expect(outcomeOf(cue, 2)).toBe('correct');
    expect(outcomeOf(cue, 1)).toBe('wrong');
  });

  it('R47: only a correct answer moves on by itself, after 1.2 s', () => {
    expect(autoAdvanceMs('correct')).toBe(CORRECT_FEEDBACK_MS);
    expect(CORRECT_FEEDBACK_MS).toBe(1200);
    expect(autoAdvanceMs('wrong')).toBeNull();
    expect(autoAdvanceMs('timeout')).toBeNull();
  });

  it('R19, R20, R21: every format has its own instruction', () => {
    const formats: QuestionFormat[] = [
      'kana-to-romaji',
      'romaji-to-kana',
      'kanji-to-meaning',
      'meaning-to-kanji',
      'kanji-to-reading',
      'word-to-meaning',
      'meaning-to-word',
      'written-to-reading',
      'grammar-cue',
    ];
    const texts = formats.map(instructionOf);
    expect(new Set(texts).size).toBe(formats.length);
    expect(instructionOf('kanji-to-reading')).toBe('Which reading does this kanji have?');
    expect(instructionOf('written-to-reading')).toBe('How is this read?');
    expect(instructionOf('grammar-cue')).toBe('Choose the right answer.');
  });
});
