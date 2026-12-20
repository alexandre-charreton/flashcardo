/** Grading a reading attempt (R40, R41; ADR-019 §3). Pure. */
import { attemptPercent } from './reading';
import { normalizeTypedAnswer, typedAnswerMatches } from './readingRules';

/** What grading needs of a blank; the content pack's ReadingBlank fits it. */
export interface GradableBlank {
  readonly kind: 'auto' | 'self' | 'free';
  readonly accepted: readonly string[];
}

export type SelfMark = 'right' | 'wrong';

export interface AttemptResult {
  readonly finished: boolean;
  readonly correct: number;
  readonly counted: number;
  readonly percent: number;
}

export function gradeAuto(blank: GradableBlank, given: string): boolean {
  return typedAnswerMatches(given, blank.accepted);
}

/** A self-marked blank with an answer waits for "I was right" / "I was wrong"; an empty one is wrong (R40). */
export function needsMark(blank: GradableBlank, given: string): boolean {
  return blank.kind === 'self' && normalizeTypedAnswer(given) !== '';
}

/** `given[n]` is the answer typed in blank n; `marks` holds the user's self-marks by blank number. */
export function attemptResult(
  blanks: readonly GradableBlank[],
  given: readonly string[],
  marks: ReadonlyMap<number, SelfMark>,
): AttemptResult {
  let correct = 0;
  let counted = 0;
  let finished = true;
  blanks.forEach((blank, n) => {
    const answer = given[n] ?? '';
    if (blank.kind === 'free') return;
    counted += 1;
    if (blank.kind === 'auto') {
      if (gradeAuto(blank, answer)) correct += 1;
    } else if (needsMark(blank, answer)) {
      const mark = marks.get(n);
      if (mark === undefined) finished = false;
      else if (mark === 'right') correct += 1;
    }
  });
  return { finished, correct, counted, percent: attemptPercent(correct, counted) };
}
