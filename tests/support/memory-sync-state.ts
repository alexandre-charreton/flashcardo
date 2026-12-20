/** In-memory SyncStateRepository; same behaviour as the Dexie one (tests/unit/data/syncStateRepository.contract.test.ts). */
import { INITIAL_SYNC_STATE, type SyncState, type SyncStateRepository } from '../../src/data/syncStateRepository';

export function createMemorySyncStateRepository(
  initial: SyncState = INITIAL_SYNC_STATE,
): SyncStateRepository & { readonly current: () => SyncState } {
  let state = structuredClone(initial);
  return {
    current: () => state,
    get: () => Promise.resolve(structuredClone(state)),
    save(next) {
      state = structuredClone(next);
      return Promise.resolve();
    },
  };
}
