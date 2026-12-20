/**
 * The only way the UI reaches stored progress (ADR-014, docs/architecture.md §13.1). Interface only: no Dexie import
 * here, so UI code and component tests depend on this file alone.
 */
import type { ProgressEvent } from '../domain/events';
import type { EngineSettings } from '../domain/settings';

export interface ProgressRepository {
  /** Every stored event, in no particular order. */
  listEvents(): Promise<ProgressEvent[]>;
  /** Stores one event as it happens (R44). An id already stored changes nothing (sync is a union, ADR-011). */
  appendEvent(event: ProgressEvent): Promise<void>;
  /** Made once with the injected id maker, then the same value on this device. */
  deviceId(): Promise<string>;
  /** The stored settings, or DEFAULT_SETTINGS when none are stored or the stored ones are not valid. */
  getSettings(): Promise<EngineSettings>;
  /** Rejects with "Invalid settings: …" (the first problem) when validateSettings refuses them; nothing is stored then. */
  saveSettings(settings: EngineSettings): Promise<void>;
}
