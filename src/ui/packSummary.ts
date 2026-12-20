/** What the import and home screens say about a content pack (docs/architecture.md §10.6; R24, R29, R31). Pure. */
import type { ContentPack } from '../content/schema';
import type { PackInfo } from '../data/contentRepository';

export interface PackSummary {
  readonly kanji: number;
  readonly lessonItems: number;
  readonly vocab: number;
  readonly expressions: number;
  /** Grammar exercises (ADR-020); 0 before schema version 3. */
  readonly grammar: number;
  /** 'YYYY-MM-DD' from builtAt (UTC). */
  readonly builtOn: string;
  /** First 8 characters of packId. */
  readonly shortId: string;
}

/** 'YYYY-MM-DD' of an ISO date-time, in UTC. */
export const utcDay = (iso: string): string => new Date(iso).toISOString().slice(0, 10);

export const shortPackId = (packId: string): string => packId.slice(0, 8);

export function summarizePack(pack: ContentPack): PackSummary {
  const count = (subtype: ContentPack['lessons'][number]['subtype']): number =>
    pack.lessons.filter((item) => item.subtype === subtype).length;
  return {
    kanji: pack.kanji.length,
    lessonItems: pack.lessons.length,
    vocab: count('vocab'),
    expressions: count('expression'),
    grammar: count('grammar'),
    builtOn: utcDay(pack.builtAt),
    shortId: shortPackId(pack.packId),
  };
}

export function summarizePackInfo(info: PackInfo): Omit<PackSummary, 'vocab' | 'expressions' | 'grammar'> {
  return {
    kanji: info.kanjiCount,
    lessonItems: info.lessonCount,
    builtOn: utcDay(info.builtAt),
    shortId: shortPackId(info.packId),
  };
}
