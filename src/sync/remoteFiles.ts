/** The files of the Drive app folder and their content (ADR-016). Pure: no I/O. */
import { compareEvents, type ProgressEvent } from '../domain/events';
import { DEFAULT_SETTINGS } from '../domain/settings';
import type { SettingsRecord } from '../data/progressRepository';
import { readSettings } from '../data/settingsRow';
import { parseEvent } from './eventSchema';

export const PACK_FILE = 'content-pack.json';
export const MAX_EVENT_FILE_BYTES = 16 * 1024 * 1024;
export const MAX_SETTINGS_FILE_BYTES = 1024 * 1024;

const DEVICE = '[A-Za-z0-9-]{1,64}';
const MONTH = '\\d{4}-(?:0[1-9]|1[0-2])';
const EVENTS_NAME = new RegExp(`^events\\.(${DEVICE})\\.(${MONTH})\\.jsonl$`);
const SETTINGS_NAME = new RegExp(`^settings\\.(${DEVICE})\\.json$`);

export const eventFileName = (device: string, month: string): string => `events.${device}.${month}.jsonl`;
export const settingsFileName = (device: string): string => `settings.${device}.json`;

export type RemoteName =
  | { readonly kind: 'events'; readonly device: string; readonly month: string }
  | { readonly kind: 'settings'; readonly device: string }
  | { readonly kind: 'pack' }
  | { readonly kind: 'other' };

/** Names that do not match exactly (another device id shape, a bad month, another file) are 'other' and ignored. */
export function parseRemoteName(name: string): RemoteName {
  if (name === PACK_FILE) return { kind: 'pack' };
  const events = EVENTS_NAME.exec(name);
  if (events?.[1] !== undefined && events[2] !== undefined) {
    return { kind: 'events', device: events[1], month: events[2] };
  }
  const settings = SETTINGS_NAME.exec(name);
  if (settings?.[1] !== undefined) return { kind: 'settings', device: settings[1] };
  return { kind: 'other' };
}

/** The UTC month of a time, 'yyyy-mm'. */
export function monthOf(ts: number): string {
  return new Date(ts).toISOString().slice(0, 7);
}

/** Each month's events, in replay order. */
export function groupByMonth(events: readonly ProgressEvent[]): Map<string, ProgressEvent[]> {
  const groups = new Map<string, ProgressEvent[]>();
  for (const event of [...events].sort(compareEvents)) {
    const month = monthOf(event.ts);
    const list = groups.get(month);
    if (list) list.push(event);
    else groups.set(month, [event]);
  }
  return groups;
}

export function encodeEvents(events: readonly ProgressEvent[]): string {
  return events.map((event) => JSON.stringify(event) + '\n').join('');
}

/** Valid lines of `device`'s file; a line that is not JSON, not a valid event or of another device is counted. */
export function decodeEvents(
  text: string,
  device: string,
): { readonly events: ProgressEvent[]; readonly rejected: number } {
  const events: ProgressEvent[] = [];
  let rejected = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let value: unknown;
    try {
      value = JSON.parse(line);
    } catch {
      rejected += 1;
      continue;
    }
    const event = parseEvent(value);
    if (event?.device === device) events.push(event);
    else rejected += 1;
  }
  return { events, rejected };
}

const SETTINGS_FORMAT = 'flashcardo-settings';

export function encodeSettings(record: SettingsRecord): string {
  return JSON.stringify({ format: SETTINGS_FORMAT, version: 1, savedAt: record.savedAt, settings: record.settings });
}

/** Null when the text is not a version 1 settings file, or its settings are not valid. */
export function decodeSettings(text: string): SettingsRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null) return null;
  const file = value as Record<string, unknown>;
  const { savedAt } = file;
  if (file.format !== SETTINGS_FORMAT || file.version !== 1) return null;
  if (typeof savedAt !== 'number' || !Number.isFinite(savedAt) || savedAt < 0) return null;
  const settings = readSettings(file.settings);
  // readSettings gives the DEFAULT_SETTINGS object itself only when the value is not valid settings.
  return settings === DEFAULT_SETTINGS ? null : { settings, savedAt };
}
