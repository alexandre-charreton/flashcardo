/** Score rules (R4, R13–R16, R43). Only quiz answers (R13) and the user by hand (R53) change a score; see progress.ts. */
export const SCORE_MIN = 0;
export const SCORE_MAX = 10;
/** R4: known from this score. */
export const KNOWN_SCORE = 8;
/** R43: a newly learned item. */
export const INITIAL_SCORE = 0;

export type AnswerOutcome = 'correct' | 'wrong' | 'timeout';

const CHANGE: Readonly<Record<AnswerOutcome, number>> = { correct: 1, wrong: -2, timeout: -2 };

/** R14 +1 / −2, R15 a time-out is wrong, R16 clamped to 0..10. */
export function scoreAfterQuizAnswer(score: number, outcome: AnswerOutcome): number {
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN, score + CHANGE[outcome]));
}

export function isKnown(score: number): boolean {
  return score >= KNOWN_SCORE;
}
