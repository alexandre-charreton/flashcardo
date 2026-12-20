/** The app's ProgressRepository on Dexie (ADR-014, docs/architecture.md §13.1). */
import type { FlashcardoDb } from './db';
import type { ProgressRepository } from './progressRepository';
import { assertValidSettings, readSettings } from './settingsRow';

export function createDexieProgressRepository(db: FlashcardoDb, newId: () => string): ProgressRepository {
  return {
    listEvents: () => db.events.toArray(),

    async appendEvent(event) {
      // put by id: the same event stored twice is still one row.
      await db.events.put(event);
    },

    deviceId() {
      // One rw transaction: two first calls at once still agree on one id.
      return db.transaction('rw', db.local, async () => {
        const row = await db.local.get('device');
        if (row?.key === 'device') return row.value;
        const value = newId();
        await db.local.put({ key: 'device', value });
        return value;
      });
    },

    async getSettings() {
      const row = await db.local.get('settings');
      return readSettings(row?.value);
    },

    async saveSettings(settings) {
      assertValidSettings(settings);
      await db.local.put({ key: 'settings', value: settings });
    },
  };
}
