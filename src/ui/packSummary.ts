/** What the import and home screens say about a content pack (docs/architecture.md §10.6; R24, R29, R31). Pure. */
import type { ContentPack } from '../content/schema';
import type { PackInfo } from '../data/contentRepository';

export interface PackSummary {
  readonly kanji: number;
  readonly lessonItems: number;
  readonly vocab: number;
  readonly expressions: number;
  /** 'YYYY-MM-DD' from builtAt (UTC). */
  readonly builtOn: string;
  /** First 8 characters of packId. */
  readonly shortId: string;
}

/** 'YYYY-MM-DD' of an ISO date-time, in UTC. */
export const utcDay = (iso: string): string => new Date(iso).toISOString().slice(0, 10);

export const shortPackId = (packId: string): string => packId.slice(0, 8);

export function summarizePack(pack: ContentPack): PackSummary {
  const expressions = pack.lessons.filter((item) => item.subtype === 'expression').length;
  return {
    kanji: pack.kanji.length,
    lessonItems: pack.lessons.length,
    vocab: pack.lessons.length - expressions,
    expressions,
    builtOn: utcDay(pack.builtAt),
    shortId: shortPackId(pack.packId),
  };
}

export function summarizePackInfo(info: PackInfo): Omit<PackSummary, 'vocab' | 'expressions'> {
  return {
    kanji: info.kanjiCount,
    lessonItems: info.lessonCount,
    builtOn: utcDay(info.builtAt),
    shortId: shortPackId(info.packId),
  };
}
