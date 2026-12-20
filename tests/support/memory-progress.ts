/** In-memory ProgressRepository for component tests. Same behaviour as the Dexie one, proven by
 *  tests/unit/data/progressRepository.contract.test.ts. */
import type { ProgressRepository } from '../../src/data/progressRepository';
import { assertValidSettings, readSettings } from '../../src/data/settingsRow';
import type { ProgressEvent } from '../../src/domain/events';
import type { EngineSettings } from '../../src/domain/settings';

export function createMemoryProgressRepository(
  newId: () => string,
  initial: { events?: readonly ProgressEvent[]; settings?: EngineSettings } = {},
): ProgressRepository & { readonly stored: () => readonly ProgressEvent[] } {
  const events = new Map<string, ProgressEvent>((initial.events ?? []).map((e) => [e.id, e]));
  let settings: unknown = initial.settings;
  let device: string | null = null;
  return {
    stored: () => [...events.values()],
    listEvents: () => Promise.resolve([...events.values()]),
    appendEvent(event) {
      if (!events.has(event.id)) events.set(event.id, event);
      return Promise.resolve();
    },
    deviceId() {
      device ??= newId();
      return Promise.resolve(device);
    },
    getSettings: () => Promise.resolve(readSettings(settings)),
    saveSettings(next) {
      try {
        assertValidSettings(next);
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
      settings = structuredClone(next);
      return Promise.resolve();
    },
  };
}
