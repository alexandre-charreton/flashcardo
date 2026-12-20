/** The app's content repository: Dexie on IndexedDB (ADR-008). */
import type { ContentRepository } from '../data/contentRepository';
import { FlashcardoDb } from '../data/db';
import { createDexieRepository } from '../data/dexieRepository';

/** The app's repository: Dexie, plus a best-effort navigator.storage.persist() after each successful import. */
export function openAppRepository(): ContentRepository {
  const repository = createDexieRepository(new FlashcardoDb(), () => new Date());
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
