/** Pure answer-feedback rules for the question screens (R47; ADR-015 §2). */
import type { QuestionFormat } from '../../domain/formats';
import type { Question } from '../../domain/questions';
import type { AnswerOutcome } from '../../domain/score';
import { CORRECT_FEEDBACK_MS } from '../../domain/timer';

/** `chosenIndex` null = the time ran out (R15, R47.3). */
export function outcomeOf(question: Question, chosenIndex: number | null): AnswerOutcome {
  if (chosenIndex === null) return 'timeout';
  // A grammar cue may have several right options (decisions.md 2026-12-20).
  return question.correctIndexes.includes(chosenIndex) ? 'correct' : 'wrong';
}

/** R47.1: a correct answer moves on after 1.2 s; a wrong answer or a time-out waits for the user (R47.2, R47.3). */
export function autoAdvanceMs(outcome: AnswerOutcome): number | null {
  return outcome === 'correct' ? CORRECT_FEEDBACK_MS : null;
}

const INSTRUCTIONS: Readonly<Record<QuestionFormat, string>> = {
  'kana-to-romaji': 'Which rōmaji is this kana?',
  'romaji-to-kana': 'Which kana is this?',
  'kanji-to-meaning': 'What does this kanji mean?',
  'meaning-to-kanji': 'Which kanji means this?',
  'kanji-to-reading': 'Which reading does this kanji have?',
  'word-to-meaning': 'What does this mean?',
  'meaning-to-word': 'Which word means this?',
  'written-to-reading': 'How is this read?',
  'grammar-cue': 'Choose the right answer.',
};

export function instructionOf(format: QuestionFormat): string {
  return INSTRUCTIONS[format];
}

export const FEEDBACK_TEXT: Readonly<Record<AnswerOutcome, string>> = {
  correct: 'Correct!',
  wrong: 'Wrong: the answer is highlighted.',
  timeout: 'Time is up: the answer is highlighted.',
};
