/** A SyncController for screen tests: its status is set by the test, and its calls are recorded (T-5-06). */
import type { SyncController, SyncStatus } from '../../src/sync/controller';

export type FakeSync = SyncController & {
  setStatus(status: SyncStatus): void;
  /** Raises the revision, as a run that changed local data does. */
  bump(): void;
  readonly calls: string[];
};

export function createFakeSync(status: SyncStatus = { state: 'off' }): FakeSync {
  const listeners = new Set<() => void>();
  const calls: string[] = [];
  let current = status;
  let revision = 0;
  const notify = (): void => {
    for (const listener of listeners) listener();
  };
  return {
    calls,
    setStatus(next) {
      current = next;
      notify();
    },
    bump() {
      revision += 1;
      notify();
    },
    getStatus: () => current,
    getRevision: () => revision,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      calls.push('start');
      return Promise.resolve();
    },
    prepareConnect() {
      calls.push('prepareConnect');
    },
    connect() {
      calls.push('connect');
      return Promise.resolve();
    },
    syncNow() {
      calls.push('syncNow');
      return Promise.resolve();
    },
    requestSync() {
      calls.push('requestSync');
    },
    disconnect() {
      calls.push('disconnect');
      return Promise.resolve();
    },
  };
}
