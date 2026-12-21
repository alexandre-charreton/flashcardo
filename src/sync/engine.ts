/** One sync run (ADR-016, docs/architecture.md §14.4): pull, merge and push events, settings and the pack. */
import { parseContentPack } from '../content/parsePack';
import { MAX_PACK_BYTES } from '../content/schema';
import type { ContentRepository, PackInfo } from '../data/contentRepository';
import type { ProgressRepository, SettingsRecord } from '../data/progressRepository';
import type { SyncState, SyncStateRepository } from '../data/syncStateRepository';
import type { Clock } from '../domain/types';
import type { RemoteFile, SyncPort } from './port';
import {
  decodeEvents,
  decodeSettings,
  encodeEvents,
  encodeSettings,
  eventFileName,
  groupByMonth,
  MAX_EVENT_FILE_BYTES,
  MAX_SETTINGS_FILE_BYTES,
  PACK_FILE,
  parseRemoteName,
  settingsFileName,
} from './remoteFiles';

export interface SyncDeps {
  readonly port: SyncPort;
  readonly progress: ProgressRepository;
  readonly content: ContentRepository;
  readonly state: SyncStateRepository;
  readonly clock: Clock;
}

export type PackOutcome = 'none' | 'same' | 'pulled' | 'pushed' | 'rejected' | 'needs-import';

export interface SyncReport {
  /** Events read from Drive files (new or already known). */
  readonly pulledEvents: number;
  readonly rejectedLines: number;
  /** Files over their size limit. */
  readonly skippedFiles: number;
  readonly pushedFiles: number;
  readonly settings: 'kept' | 'pulled' | 'pushed';
  readonly pack: PackOutcome;
  /** Local events, settings or pack changed: the screens should read their data again. */
  readonly changed: boolean;
}

/**
 * The version of the event kinds this app reads. An app that does not know a kind skips its lines and still notes the file
 * as read, so each new kind raises this: after its update the app reads every event file once more (ADR-022 §4).
 */
const EVENT_KINDS = 'k2';
const cursorOf = (fileKey: string): string => `${EVENT_KINDS}:${fileKey}`;

/** A remote event file's line count, or null when its appProperties do not give one. */
function countOf(file: RemoteFile): number | null {
  const text = file.appProperties.count;
  const count = text === undefined ? Number.NaN : Number(text);
  return Number.isInteger(count) && count >= 0 ? count : null;
}

/** Settings order: the later save wins; for the same moment, the larger settings text (the same on every device). */
function newer(a: SettingsRecord, b: SettingsRecord): boolean {
  return a.savedAt !== b.savedAt ? a.savedAt > b.savedAt : JSON.stringify(a.settings) > JSON.stringify(b.settings);
}

interface PackMeta {
  readonly packId: string;
  readonly builtAt: string;
}
const packNewer = (a: PackMeta, b: PackMeta): boolean =>
  a.builtAt !== b.builtAt ? a.builtAt > b.builtAt : a.packId > b.packId;
const packProps = (info: PackMeta): Record<string, string> => ({ packId: info.packId, builtAt: info.builtAt });

/**
 * Drive allows two files with one name (two tabs or two devices creating it at once). For each name, the file with the
 * smallest id is the one read and written, the same on every device (ADR-016 §8).
 */
function canonicalFiles(files: readonly RemoteFile[]): ReadonlyMap<string, RemoteFile> {
  const byName = new Map<string, RemoteFile>();
  for (const file of files) {
    const known = byName.get(file.name);
    if (known === undefined || file.id < known.id) byName.set(file.name, file);
  }
  return byName;
}

export async function runSync(deps: SyncDeps): Promise<SyncReport> {
  const { port, progress, content, state, clock } = deps;
  // Read-modify-write on each save: the controller may change the token or the connection during a run.
  const saveState = async (change: (current: SyncState) => SyncState): Promise<void> => {
    await state.save(change(await state.get()));
  };
  const device = await progress.deviceId();
  const files = await port.list();
  const canonical = canonicalFiles(files);
  // The pull cursor is kept by name; another copy of a name is kept by name and id, so the copies do not overwrite it.
  const cursorKey = (file: RemoteFile): string =>
    cursorOf(canonical.get(file.name)?.id === file.id ? file.name : `${file.name}#${file.id}`);
  const pulledBefore = (await state.get()).pulled;
  let rejectedLines = 0;
  let skippedFiles = 0;
  let pushedFiles = 0;
  let pulledEvents = 0;

  // 1. Events of every device's files that changed since they were last merged (this device's too: ADR-016 §3).
  const eventCountBefore = (await progress.listEvents()).length;
  for (const file of files) {
    const name = parseRemoteName(file.name);
    if (name.kind !== 'events') continue;
    const count = countOf(file);
    const key = cursorKey(file);
    if (count !== null && pulledBefore[key] === count) continue;
    if (file.size > MAX_EVENT_FILE_BYTES) {
      skippedFiles += 1;
      continue;
    }
    const decoded = decodeEvents(await port.download(file), name.device);
    await progress.appendEvents(decoded.events);
    pulledEvents += decoded.events.length;
    rejectedLines += decoded.rejected;
    if (count !== null) await saveState((s) => ({ ...s, pulled: { ...s.pulled, [key]: count } }));
  }
  let changed = (await progress.listEvents()).length > eventCountBefore;

  // 2. Settings: the newest record wins (ADR-016 §4).
  const local = await progress.getSettingsRecord();
  let newest: SettingsRecord | null = null;
  for (const file of files) {
    if (parseRemoteName(file.name).kind !== 'settings') continue;
    const savedAt = Number(file.appProperties.savedAt);
    // A remote save older than the local one cannot win: no need to read it.
    if (Number.isFinite(savedAt) && savedAt < local.savedAt) continue;
    if (file.size > MAX_SETTINGS_FILE_BYTES) {
      skippedFiles += 1;
      continue;
    }
    const record = decodeSettings(await port.download(file));
    if (record === null) rejectedLines += 1;
    else if (newest === null || newer(record, newest)) newest = record;
  }
  let settings: SyncReport['settings'] = 'kept';
  if (newest !== null && newer(newest, local)) {
    await progress.saveSettings(newest.settings, newest.savedAt);
    settings = 'pulled';
    changed = true;
  } else if (local.savedAt > 0 && (newest === null || newer(local, newest))) {
    const own = canonical.get(settingsFileName(device));
    const body = encodeSettings(local);
    const props = { savedAt: String(local.savedAt) };
    if (own) await port.update(own, body, props);
    else await port.create(settingsFileName(device), body, props);
    pushedFiles += 1;
    settings = 'pushed';
  }

  // 3. The pack: the later build wins; a device without a pack takes the remote one (ADR-016 §5).
  const pack = await syncPack(port, content, canonical.get(PACK_FILE) ?? null);
  if (pack === 'pulled') changed = true;
  if (pack === 'pushed') pushedFiles += 1;

  // 4. This device's events, one file per month, uploaded when it holds more than the file says (ADR-016 §2–§3).
  const own = (await progress.listEvents()).filter((e) => e.device === device);
  for (const [month, events] of groupByMonth(own)) {
    const name = eventFileName(device, month);
    const remote = canonical.get(name);
    if (remote && events.length <= (countOf(remote) ?? -1)) continue;
    const props = { count: String(events.length) };
    if (remote) await port.update(remote, encodeEvents(events), props);
    else await port.create(name, encodeEvents(events), props);
    pushedFiles += 1;
    await saveState((s) => ({ ...s, pulled: { ...s.pulled, [cursorOf(name)]: events.length } }));
  }

  await saveState((s) => ({ ...s, lastSyncedAt: clock.now() }));
  return { pulledEvents, rejectedLines, skippedFiles, pushedFiles, settings, pack, changed };
}

async function syncPack(port: SyncPort, content: ContentRepository, remote: RemoteFile | null): Promise<PackOutcome> {
  const local: PackInfo | null = await content.getPackInfo();
  const push = async (): Promise<PackOutcome> => {
    if (local === null) return 'none';
    const text = await content.getPackText();
    if (text === null) return 'needs-import';
    if (remote) await port.update(remote, text, packProps(local));
    else await port.create(PACK_FILE, text, packProps(local));
    return 'pushed';
  };
  if (remote === null) return push();

  const { packId, builtAt } = remote.appProperties;
  const known = packId !== undefined && builtAt !== undefined ? { packId, builtAt } : null;
  if (local !== null && known !== null) {
    if (known.packId === local.packId) return 'same';
    if (packNewer(local, known)) return push();
  }
  if (remote.size > MAX_PACK_BYTES) return 'rejected';
  const text = await port.download(remote);
  const parsed = parseContentPack(text, new TextEncoder().encode(text).length);
  if (!parsed.ok) return 'rejected';
  if (local !== null) {
    if (parsed.pack.packId === local.packId) return 'same';
    if (packNewer(local, parsed.pack)) return push();
  }
  await content.replacePack(parsed.pack);
  return 'pulled';
}
