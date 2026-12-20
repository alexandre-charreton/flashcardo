/** The app's storage: Dexie on IndexedDB (ADR-008, ADR-014). Content and progress share one database. */
import type { ContentRepository } from '../data/contentRepository';
import { FlashcardoDb } from '../data/db';
import { createDexieProgressRepository } from '../data/dexieProgressRepository';
import { createDexieRepository } from '../data/dexieRepository';
import type { ProgressRepository } from '../data/progressRepository';

/** The app's repository: Dexie, plus a best-effort navigator.storage.persist() after each successful import. */
export function openAppRepository(db: FlashcardoDb = new FlashcardoDb()): ContentRepository {
  const repository = createDexieRepository(db, () => new Date());
  return {
    ...repository,
    async replacePack(pack) {
      const info = await repository.replacePack(pack);
      // Best effort: the browser may refuse or not support it; the import has succeeded either way.
      navigator.storage?.persist?.().catch(() => undefined);
      return info;
    },
  };
}

export function openAppStorage(newId: () => string): {
  readonly repository: ContentRepository;
  readonly progress: ProgressRepository;
} {
  const db = new FlashcardoDb();
  return { repository: openAppRepository(db), progress: createDexieProgressRepository(db, newId) };
}
