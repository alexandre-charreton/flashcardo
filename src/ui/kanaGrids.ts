/**
 * The Kanas browse chart (user request 2026-12-20): gojūon grids, one row per consonant and one column per vowel
 * (a i u e o; combined sounds: ya yu yo). Display only: the R25 item order (learning, quizzes) is unchanged.
 */
import { kanaItemById, toKatakana } from '../content/kana';
import type { KanaItem } from '../domain/items';

export interface KanaGrid {
  readonly script: 'Hiragana' | 'Katakana';
  readonly title: 'Basic' | 'Voiced' | 'Combined' | 'Extended';
  readonly columns: 3 | 5;
  /** Each row has `columns` cells; null is an empty cell (no such kana, e.g. yi, ye). */
  readonly rows: readonly (readonly (KanaItem | null)[])[];
}

/** Rows of hiragana, cells separated by spaces, `_` for an empty cell. */
const BASIC = [
  'あ い う え お',
  'か き く け こ',
  'さ し す せ そ',
  'た ち つ て と',
  'な に ぬ ね の',
  'は ひ ふ へ ほ',
  'ま み む め も',
  'や _ ゆ _ よ',
  'ら り る れ ろ',
  'わ _ _ _ を',
  'ん _ _ _ _',
];
const VOICED = ['が ぎ ぐ げ ご', 'ざ じ ず ぜ ぞ', 'だ ぢ づ で ど', 'ば び ぶ べ ぼ', 'ぱ ぴ ぷ ぺ ぽ'];
const COMBINED = ['き', 'し', 'ち', 'に', 'ひ', 'み', 'り', 'ぎ', 'じ', 'び', 'ぴ'].map((k) => `${k}ゃ ${k}ゅ ${k}ょ`);
/** Extended katakana, already in katakana. */
const EXTENDED = [
  '_ ウィ _ ウェ ウォ',
  'ヴァ ヴィ ヴ ヴェ ヴォ',
  '_ _ _ シェ _',
  '_ _ _ ジェ _',
  '_ _ _ チェ _',
  '_ ティ トゥ _ _',
  '_ ディ ドゥ _ _',
  '_ _ デュ _ _',
  'ファ フィ _ フェ フォ',
];

function cell(kana: string): KanaItem | null {
  if (kana === '_') return null;
  const item = kanaItemById(`kana:${kana}`);
  if (!item) throw new Error(`The kana chart names ${kana}, which is not in the kana table.`);
  return item;
}

function grid(
  script: KanaGrid['script'],
  title: KanaGrid['title'],
  columns: KanaGrid['columns'],
  rows: readonly string[],
): KanaGrid {
  const toScript = (kana: string): string => (script === 'Katakana' && title !== 'Extended' ? toKatakana(kana) : kana);
  return { script, title, columns, rows: rows.map((row) => row.split(' ').map((k) => cell(toScript(k)))) };
}

/** Hiragana basic, voiced, combined; the same in katakana; then the extended katakana. */
export function kanaChart(): KanaGrid[] {
  const scripts = (['Hiragana', 'Katakana'] as const).flatMap((script) => [
    grid(script, 'Basic', 5, BASIC),
    grid(script, 'Voiced', 5, VOICED),
    grid(script, 'Combined', 3, COMBINED),
  ]);
  return [...scripts, grid('Katakana', 'Extended', 5, EXTENDED)];
}
