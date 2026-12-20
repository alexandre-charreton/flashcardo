/** Finds the right option of a kana question from the built-in table (R25), for component and e2e tests. */
import { KANA_ITEMS } from '../../src/content/kana';

/** -1 when the question is not a kana question or no option is right. */
export function correctKanaOption(format: string, prompt: string, options: readonly string[]): number {
  if (format === 'kana-to-romaji') {
    const item = KANA_ITEMS.find((k) => k.kana === prompt);
    return item ? options.indexOf(item.romaji) : -1;
  }
  if (format === 'romaji-to-kana') {
    return options.findIndex((o) => KANA_ITEMS.some((k) => k.kana === o && k.romaji === prompt));
  }
  return -1;
}

/** The item id a kana prompt stands for (the prompt kana, or the kana of the right option). */
export function kanaIdOf(format: string, prompt: string, options: readonly string[]): string {
  if (format === 'kana-to-romaji') return `kana:${prompt}`;
  return `kana:${options[correctKanaOption(format, prompt, options)] ?? '?'}`;
}
