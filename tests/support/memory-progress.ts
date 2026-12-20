/** In-memory ProgressRepository for component tests. Same behaviour as the Dexie one, proven by
 *  tests/unit/data/progressRepository.contract.test.ts. */
import type { ProgressRepository } from '../../src/data/progressRepository';
import { assertValidSettings, readSettingsRecord } from '../../src/data/settingsRow';
import type { ProgressEvent } from '../../src/domain/events';
import type { EngineSettings } from '../../src/domain/settings';

export function createMemoryProgressRepository(
  newId: () => string,
  initial: { events?: readonly ProgressEvent[]; settings?: EngineSettings } = {},
): ProgressRepository & { readonly stored: () => readonly ProgressEvent[] } {
  const events = new Map<string, ProgressEvent>((initial.events ?? []).map((e) => [e.id, e]));
  let settings: unknown = initial.settings;
  let savedAt = 0;
  let device: string | null = null;
  return {
    stored: () => [...events.values()],
    listEvents: () => Promise.resolve([...events.values()]),
    appendEvent(event) {
      if (!events.has(event.id)) events.set(event.id, event);
      return Promise.resolve();
    },
    appendEvents(list) {
      for (const event of list) if (!events.has(event.id)) events.set(event.id, event);
      return Promise.resolve();
    },
    deviceId() {
      device ??= newId();
      return Promise.resolve(device);
    },
    getSettings: () => Promise.resolve(readSettingsRecord(settings, savedAt).settings),
    getSettingsRecord: () => Promise.resolve(readSettingsRecord(settings, savedAt)),
    saveSettings(next, at) {
      try {
        assertValidSettings(next);
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
      settings = structuredClone(next);
      savedAt = at;
      return Promise.resolve();
    },
  };
}
