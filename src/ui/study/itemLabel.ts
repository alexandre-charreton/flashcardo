/** A short text naming an item on result screens. Pure. */
import type { Item } from '../../domain/items';
import { meaningWithTransitivity } from '../itemText';

export function itemLabel(item: Item): { readonly jp: string; readonly gloss: string } {
  switch (item.category) {
    case 'kana':
      return { jp: item.kana, gloss: item.romaji };
    case 'kanji':
      return { jp: item.kanji, gloss: item.meanings.join(', ') };
    case 'lesson':
      if (item.subtype === 'grammar') return { jp: item.title, gloss: `Grammar, lesson ${String(item.lesson)}` };
      return {
        jp: item.written,
        gloss: item.meanings.map((m) => meaningWithTransitivity(m, item.transitivity)).join('; '),
      };
  }
}
