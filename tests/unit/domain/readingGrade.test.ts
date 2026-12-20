import { describe, expect, it } from 'vitest';
import type { ReadingBlank } from '../../../src/content/schema';
import { attemptResult, gradeAuto, needsMark, type SelfMark } from '../../../src/domain/readingGrade';

const BLANKS: ReadingBlank[] = [
  { kind: 'auto', accepted: ['やま', '山'] },
  { kind: 'auto', accepted: ['b'] },
  { kind: 'self', accepted: ['やまのちかくにかわがありますよ。'] },
  { kind: 'self', accepted: ['He climbs the mountain.'] },
  { kind: 'free', accepted: [] },
];
const marks = (entries: [number, SelfMark][] = []): ReadonlyMap<number, SelfMark> => new Map(entries);

describe('reading grading', () => {
  it('R40: an automatic answer matches any accepted form after normalisation; an empty one is wrong', () => {
    expect(gradeAuto(BLANKS[0] as ReadingBlank, ' ヤマ ')).toBe(true);
    expect(gradeAuto(BLANKS[0] as ReadingBlank, '山。')).toBe(true);
    expect(gradeAuto(BLANKS[1] as ReadingBlank, 'Ｂ')).toBe(true);
    expect(gradeAuto(BLANKS[1] as ReadingBlank, 'c')).toBe(false);
    expect(gradeAuto(BLANKS[1] as ReadingBlank, '')).toBe(false);
  });

  it('R41: the result is correct answers over counted answers, with self-marked answers waiting for a mark', () => {
    const given = ['やま', 'c', 'わたしの文', 'He climbs.', 'anything'];
    expect(needsMark(BLANKS[2] as ReadingBlank, given[2] ?? '')).toBe(true);
    expect(needsMark(BLANKS[0] as ReadingBlank, 'やま')).toBe(false);
    expect(needsMark(BLANKS[4] as ReadingBlank, 'x')).toBe(false);
    expect(attemptResult(BLANKS, given, marks())).toEqual({ finished: false, correct: 1, counted: 4, percent: 25 });
    expect(attemptResult(BLANKS, given, marks([[2, 'right']]))).toMatchObject({ finished: false });
    expect(
      attemptResult(
        BLANKS,
        given,
        marks([
          [2, 'right'],
          [3, 'wrong'],
        ]),
      ),
    ).toEqual({
      finished: true,
      correct: 2,
      counted: 4,
      percent: 50,
    });
    // The percent is rounded down.
    const three: ReadingBlank[] = [BLANKS[0], BLANKS[0], BLANKS[0]].filter((b): b is ReadingBlank => b !== undefined);
    expect(attemptResult(three, ['やま', 'やま', 'x'], marks()).percent).toBe(66);
  });

  it('R40: an empty self-marked answer is wrong without asking', () => {
    expect(needsMark(BLANKS[2] as ReadingBlank, '  ')).toBe(false);
    const result = attemptResult(BLANKS, ['やま', 'b', ' ', '', ''], marks([[2, 'right']]));
    // A mark on an empty answer does not count: it is wrong.
    expect(result).toEqual({ finished: true, correct: 2, counted: 4, percent: 50 });
  });

  it('R41: a reading with nothing to count is finished at 100 %', () => {
    expect(attemptResult([{ kind: 'free', accepted: [] }], [''], marks())).toEqual({
      finished: true,
      correct: 0,
      counted: 0,
      percent: 100,
    });
  });
});
