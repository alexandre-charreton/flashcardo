/** The app's ProgressRepository on Dexie (ADR-014, docs/architecture.md §13.1). */
import type { FlashcardoDb } from './db';
import type { ProgressRepository } from './progressRepository';
import { assertValidSettings, readSettingsRecord } from './settingsRow';

export function createDexieProgressRepository(db: FlashcardoDb, newId: () => string): ProgressRepository {
  return {
    listEvents: () => db.events.toArray(),

    async appendEvent(event) {
      // put by id: the same event stored twice is still one row.
      await db.events.put(event);
    },

    async appendEvents(events) {
      // One transaction; bulkPut by id, so events already stored are rewritten with the same content.
      await db.transaction('rw', db.events, async () => {
        const known = new Set(
          await db.events
            .where('id')
            .anyOf(events.map((e) => e.id))
            .primaryKeys(),
        );
        await db.events.bulkPut(events.filter((e) => !known.has(e.id)));
      });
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
      return (await this.getSettingsRecord()).settings;
    },

    async getSettingsRecord() {
      const row = await db.local.get('settings');
      return row?.key === 'settings' ? readSettingsRecord(row.value, row.savedAt) : readSettingsRecord(undefined, 0);
    },

    async saveSettings(settings, savedAt) {
      assertValidSettings(settings);
      await db.local.put({ key: 'settings', value: settings, savedAt });
    },
  };
}
