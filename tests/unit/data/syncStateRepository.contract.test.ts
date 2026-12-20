import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { FlashcardoDb } from '../../../src/data/db';
import { createDexieSyncStateRepository } from '../../../src/data/dexieSyncStateRepository';
import {
  INITIAL_SYNC_STATE,
  readSyncState,
  type SyncState,
  type SyncStateRepository,
} from '../../../src/data/syncStateRepository';
import { createMemorySyncStateRepository } from '../../support/memory-sync-state';

let dbCount = 0;
const uniqueName = (): string => `flashcardo-sync-state-${++dbCount}`;

const SAVED: SyncState = {
  connected: true,
  token: { accessToken: 'token-1', expiresAt: 5000 },
  lastSyncedAt: 4000,
  pulled: { 'events.device-a.2026-12.jsonl': 12 },
};

describe.each<[string, () => SyncStateRepository]>([
  ['dexie', () => createDexieSyncStateRepository(new FlashcardoDb(uniqueName()))],
  ['memory', () => createMemorySyncStateRepository()],
])('SyncStateRepository (%s)', (_name, make) => {
  it('D3: the sync state is the initial one until saved, then the saved one', async () => {
    const repo = make();
    expect(await repo.get()).toEqual(INITIAL_SYNC_STATE);
    await repo.save(SAVED);
    expect(await repo.get()).toEqual(SAVED);
    await repo.save(INITIAL_SYNC_STATE);
    expect(await repo.get()).toEqual(INITIAL_SYNC_STATE);
  });
});

describe('readSyncState', () => {
  it('D3: a damaged sync row reads as the initial state', () => {
    expect(readSyncState(SAVED)).toEqual(SAVED);
    expect(readSyncState(undefined)).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState('nonsense')).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, connected: 'yes' })).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, token: { accessToken: 7, expiresAt: 1 } })).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, lastSyncedAt: 'today' })).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, pulled: { a: -1 } })).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, pulled: null })).toEqual(INITIAL_SYNC_STATE);
    expect(readSyncState({ ...SAVED, token: null, lastSyncedAt: null })).toEqual({
      ...SAVED,
      token: null,
      lastSyncedAt: null,
    });
  });
});
