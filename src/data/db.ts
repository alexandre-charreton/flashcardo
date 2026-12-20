/** The device database (ADR-008, docs/architecture.md §10.5). Only src/data and src/app may import it. */
import Dexie, { type Table } from 'dexie';
import type { KanjiItem, LessonItem } from '../domain/items';
import type { PackInfo } from './contentRepository';

export interface MetaRow extends PackInfo {
  readonly key: 'pack';
}
export type StoredItem = KanjiItem | LessonItem;

export class FlashcardoDb extends Dexie {
  meta!: Table<MetaRow, string>;
  items!: Table<StoredItem, string>;

  constructor(name = 'flashcardo') {
    super(name);
    this.version(1).stores({ meta: 'key', items: 'id, category, [category+order], [category+lesson]' });
  }
}
