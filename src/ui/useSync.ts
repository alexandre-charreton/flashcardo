/** The sync status and revision, read from the injected controller (ADR-017 §4). */
import { useSyncExternalStore } from 'react';
import type { SyncStatus } from '../sync/controller';
import { useAppServices } from './appContext';

export function useSyncStatus(): SyncStatus {
  const { sync } = useAppServices();
  return useSyncExternalStore(sync.subscribe, sync.getStatus);
}

/** Goes up when a sync changed local data: hooks that read stored data depend on it to read again. */
export function useSyncRevision(): number {
  const { sync } = useAppServices();
  return useSyncExternalStore(sync.subscribe, sync.getRevision);
}
