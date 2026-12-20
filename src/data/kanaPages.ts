/** Kanas come from the built-in table (R25), so both repositories answer them the same way, with or without a pack. */
import type { ContentPack } from '../content/schema';
import { KANA_ITEMS } from '../content/kana';
import type { KanaItem } from '../domain/items';
import type { PackInfo } from './contentRepository';

export function kanaCount(): number {
  return KANA_ITEMS.length;
}

export function kanaPage(offset: number, limit: number): KanaItem[] {
  return KANA_ITEMS.slice(offset, offset + limit);
}

/** kanjiCount and lessonCount come from the arrays, not from `counts`. */
export function packInfoOf(pack: ContentPack, importedAt: string): PackInfo {
  return {
    packId: pack.packId,
    schemaVersion: pack.schemaVersion,
    builtAt: pack.builtAt,
    importedAt,
    counts: pack.counts,
    kanjiCount: pack.kanji.length,
    lessonCount: pack.lessons.length,
    readingCount: pack.readings?.length ?? 0,
    grammarCount: pack.lessons.filter((item) => item.subtype === 'grammar').length,
  };
}
