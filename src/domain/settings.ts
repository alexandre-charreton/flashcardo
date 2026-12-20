/** Engine settings, defaults and limits (R46, R47, R48.1). Stored and edited by the Settings screen (Phase 4). */
export interface EngineSettings {
  readonly learnSize: number;
  readonly reviseSize: number;
  readonly quizSize: number;
  readonly t0Seconds: number;
  readonly t10Seconds: number;
  /** R48.1 lesson pickers: null = "From the start". */
  readonly learnFrom: { readonly kanji: number | null; readonly lesson: number | null };
}

export const DEFAULT_SETTINGS: EngineSettings = {
  learnSize: 5,
  reviseSize: 15,
  quizSize: 20,
  t0Seconds: 12,
  t10Seconds: 4,
  learnFrom: { kanji: null, lesson: null },
};

export const SETTING_LIMITS = {
  learnSize: [1, 20],
  reviseSize: [5, 50],
  quizSize: [5, 50],
  seconds: [2, 60],
  kanjiLesson: [3, 23],
  lessonLesson: [0, 23],
} as const;

export type SettingKey = keyof EngineSettings | 'learnFrom.kanji' | 'learnFrom.lesson';
export interface SettingProblem {
  readonly key: SettingKey;
  readonly message: string;
}

const inRange = (value: number, [min, max]: readonly [number, number]): boolean =>
  Number.isInteger(value) && value >= min && value <= max;

export function validateSettings(settings: EngineSettings): readonly SettingProblem[] {
  const problems: SettingProblem[] = [];
  const check = (key: SettingKey, value: number, limits: readonly [number, number], name: string): void => {
    if (!inRange(value, limits)) {
      problems.push({ key, message: `${name} must be a whole number from ${limits[0]} to ${limits[1]}.` });
    }
  };
  check('learnSize', settings.learnSize, SETTING_LIMITS.learnSize, 'Learning size');
  check('reviseSize', settings.reviseSize, SETTING_LIMITS.reviseSize, 'Revision size');
  check('quizSize', settings.quizSize, SETTING_LIMITS.quizSize, 'Quiz size');
  check('t0Seconds', settings.t0Seconds, SETTING_LIMITS.seconds, 'The time at score 0');
  check('t10Seconds', settings.t10Seconds, SETTING_LIMITS.seconds, 'The time at score 10');
  if (
    problems.every((p) => p.key !== 't0Seconds' && p.key !== 't10Seconds') &&
    settings.t10Seconds > settings.t0Seconds
  ) {
    problems.push({ key: 't10Seconds', message: 'The time at score 10 cannot be longer than the time at score 0.' });
  }
  if (settings.learnFrom.kanji !== null) {
    check('learnFrom.kanji', settings.learnFrom.kanji, SETTING_LIMITS.kanjiLesson, 'The Kanjis start lesson');
  }
  if (settings.learnFrom.lesson !== null) {
    check('learnFrom.lesson', settings.learnFrom.lesson, SETTING_LIMITS.lessonLesson, 'The Lessons start lesson');
  }
  return problems;
}
