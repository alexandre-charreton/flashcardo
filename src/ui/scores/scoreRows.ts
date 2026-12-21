/** The texts of the Scores page and its search (R53, ADR-022 §5). Pure. */
import type { Item } from '../../domain/items';
import { isKnown } from '../../domain/score';
import { itemLabel } from '../study/itemLabel';

export interface RowText {
  readonly jp: string;
  /** Hiragana, or '' when the item has none or is written that way. */
  readonly reading: string;
  readonly text: string;
}

export function rowText(item: Item): RowText {
  const { jp, gloss } = itemLabel(item);
  if (item.category === 'kana') return { jp, reading: '', text: gloss };
  if (item.category === 'kanji') return { jp, reading: [...item.on, ...item.kun].join('、'), text: gloss };
  // The book page tells apart the exercises that share a title, as in Browse.
  if (item.subtype === 'grammar')
    return { jp, reading: '', text: item.ref === '' ? 'grammar' : `grammar, ${item.ref}` };
  return { jp, reading: item.reading === item.written ? '' : item.reading, text: gloss };
}

const plain = (text: string): string => text.normalize('NFKC').toLowerCase();

/** Every word of the search is somewhere in the item's texts. */
export function matchesSearch(item: Item, query: string): boolean {
  const { jp, reading, text } = rowText(item);
  const all = plain(`${jp}\n${reading}\n${text}`);
  return plain(query)
    .split(/\s+/)
    .every((word) => all.includes(word));
}

/** R4: known from score 8. */
export function stateText(learned: boolean, score: number): string {
  if (!learned) return 'Not learned';
  return `Score ${String(score)}${isKnown(score) ? ', known' : ''}`;
}
