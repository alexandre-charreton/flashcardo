/** The device database (ADR-008, docs/architecture.md §10.5). Only src/data and src/app may import it. */
import Dexie, { type Table } from 'dexie';
import type { ReadingEntry } from '../content/schema';
import type { ProgressEvent } from '../domain/events';
import type { GrammarItem, GrammarPoint, KanjiItem, LessonItem } from '../domain/items';
import type { EngineSettings } from '../domain/settings';
import type { PackInfo } from './contentRepository';
import type { SyncState } from './syncStateRepository';

/** readingCount is absent in rows stored before Phase 6, grammarCount in rows stored before Phase 7. */
export interface MetaRow extends Omit<PackInfo, 'readingCount' | 'grammarCount'> {
  readonly key: 'pack';
  readonly readingCount?: number;
  readonly grammarCount?: number;
}
export type StoredItem = KanjiItem | LessonItem | GrammarItem;
/** Per-device rows (ADR-014, ADR-016): the device id, the engine settings (with the time of the save, absent before
 *  Phase 5) and the sync state. */
export type LocalRow =
  | { readonly key: 'device'; readonly value: string }
  | { readonly key: 'settings'; readonly value: EngineSettings; readonly savedAt?: number }
  | { readonly key: 'sync'; readonly value: SyncState };
/** The imported pack's JSON, kept so the device can send it to Drive (ADR-016 §5). */
export interface PackFileRow {
  readonly key: 'pack';
  readonly text: string;
}

export class FlashcardoDb extends Dexie {
  /** Version 4 (Phase 6, ADR-018): the pack's readings. */
  readings!: Table<ReadingEntry, string>;
  /** Version 5 (Phase 7, ADR-020): the grammar-index sections the grammar items link. */
  grammarPoints!: Table<GrammarPoint, string>;
  meta!: Table<MetaRow, string>;
  items!: Table<StoredItem, string>;
  events!: Table<ProgressEvent, string>;
  local!: Table<LocalRow, string>;
  packFile!: Table<PackFileRow, string>;

  constructor(name = 'flashcardo') {
    super(name);
    this.version(1).stores({ meta: 'key', items: 'id, category, [category+order], [category+lesson]' });
    // Version 2 (Phase 4, ADR-014): progress events and per-device rows. meta and items are unchanged.
    this.version(2).stores({ events: 'id, ts', local: 'key' });
    // Version 3 (Phase 5, ADR-016): the imported pack's JSON. A pack imported before has none until imported again.
    this.version(3).stores({ packFile: 'key' });
    // Version 4 (Phase 6, ADR-018): the readings. A pack imported before has none until imported again.
    this.version(4).stores({ readings: 'id, order' });
    // Version 5 (Phase 7, ADR-020): grammar points. A pack imported before has none until imported again.
    this.version(5).stores({ grammarPoints: 'id' });
  }
}
