/** A device for sync tests: memory progress, content and sync state, with a fixed device id (T-5-04). */
import type { ContentPack } from '../../src/content/schema';
import type { Clock } from '../../src/domain/types';
import type { SyncDeps } from '../../src/sync/engine';
import type { SyncPort } from '../../src/sync/port';
import { createMemoryProgressRepository } from './memory-progress';
import { createMemoryRepository } from './memory-repository';
import { createMemorySyncStateRepository } from './memory-sync-state';
import { fixedClock } from './study-services';

export type SyncDevice = SyncDeps & {
  readonly deviceId: string;
  readonly clock: Clock & { set(ms: number): void };
  readonly progress: ReturnType<typeof createMemoryProgressRepository>;
  readonly state: ReturnType<typeof createMemorySyncStateRepository>;
};

export function createSyncDevice(
  name: string,
  port: SyncPort,
  opts: { readonly pack?: ContentPack; readonly now?: number } = {},
): SyncDevice {
  const clock = fixedClock(opts.now ?? Date.UTC(2026, 11, 20, 9));
  return {
    deviceId: name,
    port,
    clock,
    progress: createMemoryProgressRepository(() => name),
    content: createMemoryRepository(() => new Date(clock.now()), opts.pack),
    state: createMemorySyncStateRepository(),
  };
}
