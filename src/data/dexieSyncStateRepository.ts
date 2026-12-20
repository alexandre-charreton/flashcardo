/** The sync state row of the `local` table (ADR-016, ADR-017). */
import type { FlashcardoDb } from './db';
import { readSyncState, type SyncStateRepository } from './syncStateRepository';

export function createDexieSyncStateRepository(db: FlashcardoDb): SyncStateRepository {
  return {
    async get() {
      const row = await db.local.get('sync');
      return readSyncState(row?.key === 'sync' ? row.value : undefined);
    },
    async save(state) {
      await db.local.put({ key: 'sync', value: state });
    },
  };
}
