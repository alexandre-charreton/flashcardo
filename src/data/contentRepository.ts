/**
 * The only way the UI reaches stored content (ADR-008, docs/architecture.md §10.5). Interface and types only: no
 * Dexie import here, so UI code and component tests depend on this file alone.
 */
import type { ContentPack, ReadingEntry } from '../content/schema';
import type { GrammarPoint, Item } from '../domain/items';

export interface PackInfo {
  readonly packId: string;
  readonly schemaVersion: number;
  readonly builtAt: string;
  readonly importedAt: string;
  readonly counts: Readonly<Record<string, number>>;
  readonly kanjiCount: number;
  readonly lessonCount: number;
  /** 0 for a version 1 pack, and for a pack imported before Phase 6. */
  readonly readingCount: number;
  /** Grammar items among the Lessons items: 0 before schema version 3, and for a pack imported before Phase 7. */
  readonly grammarCount: number;
}

/** A reading without its content, for lists (ADR-018 §6). */
export interface ReadingSummary {
  readonly id: string;
  readonly lesson: number;
  readonly order: number;
  readonly title: string;
  readonly ref: string;
}

export interface ItemPageQuery {
  readonly category: 'kana' | 'kanji' | 'lesson';
  readonly lesson?: number;
  readonly offset: number;
  readonly limit: number;
}

export interface ContentRepository {
  getPackInfo(): Promise<PackInfo | null>;
  /** One read-write transaction (meta + items): a failed import leaves the previous pack in place. */
  replacePack(pack: ContentPack): Promise<PackInfo>;
  /** The JSON of the stored pack, kept by replacePack for sync (ADR-016 §5). Null: no pack, or imported before Phase 5. */
  getPackText(): Promise<string | null>;
  countItems(category: 'kana' | 'kanji' | 'lesson', lesson?: number): Promise<number>;
  /** Ordered by `order`. */
  listItems(query: ItemPageQuery): Promise<Item[]>;
  /** Ascending, distinct. */
  lessonsOf(category: 'kanji' | 'lesson'): Promise<number[]>;
  getItem(id: string): Promise<Item | null>;
  /** Every item of the category, in Genki order (a session needs them all for distractors, ADR-012). */
  listAllItems(category: 'kana' | 'kanji' | 'lesson'): Promise<Item[]>;
  /** The ids of every item of the category, in Genki order. */
  listItemIds(category: 'kana' | 'kanji' | 'lesson'): Promise<string[]>;
  /** Every reading of the pack, in Genki order (ADR-018). */
  listReadings(): Promise<ReadingSummary[]>;
  getReading(id: string): Promise<ReadingEntry | null>;
  /** A grammar-index section of the pack (ADR-020 §3), or null. */
  getGrammarPoint(id: string): Promise<GrammarPoint | null>;
}
