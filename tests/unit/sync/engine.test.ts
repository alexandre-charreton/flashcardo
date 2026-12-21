import { describe, expect, it } from 'vitest';
import type { ContentRepository } from '../../../src/data/contentRepository';
import { projectProgress, scoreOf, isLearned } from '../../../src/domain/progress';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { runSync } from '../../../src/sync/engine';
import type { SyncPort } from '../../../src/sync/port';
import { MAX_PACK_BYTES } from '../../../src/content/schema';
import {
  encodeEvents,
  encodeSettings,
  eventFileName,
  MAX_EVENT_FILE_BYTES,
  MAX_SETTINGS_FILE_BYTES,
  PACK_FILE,
  settingsFileName,
} from '../../../src/sync/remoteFiles';
import { createSessionRecorder } from '../../../src/ui/study/recorder';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryDrive } from '../../support/memory-drive';
import { createSyncDevice, type SyncDevice } from '../../support/sync-device';

let ids = 0;
const newId = (): string => `id-${String(++ids)}`;

/** A Learning session on `device` that learns `itemIds`. */
async function learn(device: SyncDevice, itemIds: readonly string[]): Promise<void> {
  const recorder = createSessionRecorder(
    { progress: device.progress, clock: device.clock, newId, device: device.deviceId },
    'kana',
    'learn',
  );
  await recorder.start();
  await recorder.learned(itemIds);
}

/** A Quiz session on `device` answering each item right. */
async function quiz(device: SyncDevice, itemIds: readonly string[]): Promise<void> {
  const recorder = createSessionRecorder(
    { progress: device.progress, clock: device.clock, newId, device: device.deviceId },
    'kana',
    'quiz',
  );
  await recorder.start();
  for (const id of itemIds) await recorder.answer(id, 'correct');
}

const projected = (device: SyncDevice) => projectProgress(device.progress.stored());

describe('runSync', () => {
  it("D3: events learned on device A reach device B, and B's quiz answers reach A: both project the same scores", async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    await learn(a, ['kana:あ', 'kana:い']);
    expect(await runSync(a)).toMatchObject({ pushedFiles: 1, changed: false });
    const pulled = await runSync(b);
    expect(pulled).toMatchObject({ pulledEvents: 2, changed: true });
    expect(isLearned(projected(b), 'kana:あ')).toBe(true);
    b.clock.set(b.clock.now() + 3_600_000);
    await quiz(b, ['kana:あ']);
    await runSync(b);
    expect(await runSync(a)).toMatchObject({ changed: true });
    expect(scoreOf(projected(a), 'kana:あ')).toBe(1);
    expect(projected(a)).toEqual(projected(b));
    expect(a.progress.stored()).toHaveLength(4);
    expect((await a.state.get()).lastSyncedAt).toBe(a.clock.now());
  });

  it('D3: a second run with nothing new downloads and uploads nothing', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    await learn(a, ['kana:あ']);
    await learn(b, ['kana:か']);
    await runSync(a);
    await runSync(b);
    await runSync(a);
    drive.calls.length = 0;
    expect(await runSync(a)).toEqual({
      pulledEvents: 0,
      rejectedLines: 0,
      skippedFiles: 0,
      pushedFiles: 0,
      settings: 'kept',
      pack: 'none',
      changed: false,
    });
    await runSync(b);
    expect(drive.calls).toEqual(['list', 'list']);
  });

  it('D3: a device uploads only the months whose own event count grew', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive, { now: Date.UTC(2026, 10, 30, 12) });
    await learn(a, ['kana:あ']);
    a.clock.set(Date.UTC(2026, 11, 2, 12));
    await learn(a, ['kana:い']);
    await runSync(a);
    expect(
      drive
        .files()
        .map((f) => f.name)
        .sort(),
    ).toEqual([eventFileName('device-a', '2026-11'), eventFileName('device-a', '2026-12')]);
    await quiz(a, ['kana:い']);
    drive.calls.length = 0;
    expect(await runSync(a)).toMatchObject({ pushedFiles: 1 });
    expect(drive.calls).toEqual(['list', `update ${eventFileName('device-a', '2026-12')}`]);
    expect(drive.files().find((f) => f.name.includes('2026-12'))?.appProperties).toEqual({ count: '4' });
  });

  it('D3: a run that fails part-way leaves no damage, and the next run completes the merge', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive, { now: Date.UTC(2026, 10, 30, 12) });
    const b = createSyncDevice('device-b', drive);
    await learn(a, ['kana:あ']);
    a.clock.set(Date.UTC(2026, 11, 2, 12));
    await learn(a, ['kana:い']);
    await runSync(a);
    const fail = {
      ...drive,
      download: async (file: Parameters<SyncPort['download']>[0]) => {
        if (file.name.includes('2026-12')) throw new Error('connection reset');
        return drive.download(file);
      },
    };
    await expect(runSync({ ...b, port: fail })).rejects.toThrow('connection reset');
    expect(b.progress.stored().length).toBeGreaterThan(0);
    drive.calls.length = 0;
    await runSync(b);
    expect(drive.calls.filter((c) => c.startsWith('download'))).toHaveLength(1);
    expect(projected(b)).toEqual(projected(a));
  });

  it('D3: a damaged line in a remote file is skipped and counted; the other events are merged', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    await learn(a, ['kana:あ']);
    const good = encodeEvents(a.progress.stored().map((e) => ({ ...e, device: 'phone', id: `p-${e.id}` })));
    await drive.create(eventFileName('phone', '2026-12'), good + '{"kind":"answer"}\n', { count: '3' });
    const b = createSyncDevice('device-b', drive);
    expect(await runSync(b)).toMatchObject({ pulledEvents: 2, rejectedLines: 1, changed: true });
    expect(isLearned(projected(b), 'kana:あ')).toBe(true);
  });

  it('D3: a remote event file over the size limit is skipped', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    await learn(a, ['kana:あ']);
    await runSync(a);
    const big: SyncPort = {
      ...drive,
      list: async () => (await drive.list()).map((f) => ({ ...f, size: MAX_EVENT_FILE_BYTES + 1 })),
    };
    const b = createSyncDevice('device-b', big);
    expect(await runSync(b)).toMatchObject({ skippedFiles: 1, pulledEvents: 0, changed: false });
    expect(b.progress.stored()).toEqual([]);
  });

  it('R46: the newest saved settings win on both devices; defaults never saved are not uploaded', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    expect(await runSync(a)).toMatchObject({ settings: 'kept' });
    expect(drive.files()).toEqual([]);
    const mine = { ...DEFAULT_SETTINGS, quizSize: 33 };
    await a.progress.saveSettings(mine, 1000);
    expect(await runSync(a)).toMatchObject({ settings: 'pushed' });
    expect(await runSync(b)).toMatchObject({ settings: 'pulled', changed: true });
    expect(await b.progress.getSettingsRecord()).toEqual({ settings: mine, savedAt: 1000 });
    expect(await runSync(b)).toMatchObject({ settings: 'kept', changed: false });
    const newer = { ...DEFAULT_SETTINGS, learnSize: 9 };
    await b.progress.saveSettings(newer, 2000);
    expect(await runSync(b)).toMatchObject({ settings: 'pushed' });
    expect(await runSync(a)).toMatchObject({ settings: 'pulled' });
    expect(await a.progress.getSettings()).toEqual(newer);
    expect(await runSync(a)).toMatchObject({ settings: 'kept' });
    expect(await runSync(b)).toMatchObject({ settings: 'kept' });
  });

  it('R46: two saves at the same moment settle on one of them on both devices', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    await a.progress.saveSettings({ ...DEFAULT_SETTINGS, quizSize: 11 }, 1000);
    await b.progress.saveSettings({ ...DEFAULT_SETTINGS, quizSize: 22 }, 1000);
    await runSync(a);
    await runSync(b);
    await runSync(a);
    expect(await a.progress.getSettings()).toEqual(await b.progress.getSettings());
    expect(await runSync(a)).toMatchObject({ settings: 'kept' });
    expect(await runSync(b)).toMatchObject({ settings: 'kept' });
  });

  it('R24: the pack imported on one device is downloaded by a device that has none, and the newer pack replaces an older one', async () => {
    const drive = createMemoryDrive();
    const pack = makeSyntheticPack();
    const a = createSyncDevice('device-a', drive, { pack });
    const b = createSyncDevice('device-b', drive);
    expect(await runSync(a)).toMatchObject({ pack: 'pushed' });
    expect(drive.files().find((f) => f.name === PACK_FILE)?.appProperties).toEqual({
      packId: pack.packId,
      builtAt: pack.builtAt,
    });
    expect(await runSync(b)).toMatchObject({ pack: 'pulled', changed: true });
    expect((await b.content.getPackInfo())?.packId).toBe(pack.packId);
    expect(await b.content.countItems('kanji')).toBe(3);
    expect(await runSync(b)).toMatchObject({ pack: 'same', changed: false });
    const newer = makeSyntheticPack({ kanji: pack.kanji.slice(0, 1), builtAt: '2026-12-21T10:00:00.000Z' });
    await b.content.replacePack(newer);
    expect(await runSync(b)).toMatchObject({ pack: 'pushed' });
    expect(await runSync(a)).toMatchObject({ pack: 'pulled' });
    expect((await a.content.getPackInfo())?.packId).toBe(newer.packId);
    const older = makeSyntheticPack({ lessons: pack.lessons.slice(0, 2), builtAt: '2026-12-01T10:00:00.000Z' });
    const c = createSyncDevice('device-c', drive, { pack: older });
    expect(await runSync(c)).toMatchObject({ pack: 'pulled' });
    expect((await c.content.getPackInfo())?.packId).toBe(newer.packId);
  });

  it('R24: a remote pack that fails the import check is rejected and the local pack stays', async () => {
    const drive = createMemoryDrive();
    await drive.create(PACK_FILE, '{"format":"not a pack"}', { packId: 'x', builtAt: '2099-01-01T00:00:00.000Z' });
    const pack = makeSyntheticPack();
    const a = createSyncDevice('device-a', drive, { pack });
    expect(await runSync(a)).toMatchObject({ pack: 'rejected', changed: false });
    expect((await a.content.getPackInfo())?.packId).toBe(pack.packId);
    const b = createSyncDevice('device-b', drive);
    expect(await runSync(b)).toMatchObject({ pack: 'rejected' });
    expect(await b.content.getPackInfo()).toBeNull();
  });

  it('R24: a pack imported before Phase 5 (no stored JSON) is reported as needs-import, not uploaded', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive, { pack: makeSyntheticPack() });
    const old: ContentRepository = { ...a.content, getPackText: () => Promise.resolve(null) };
    expect(await runSync({ ...a, content: old })).toMatchObject({ pack: 'needs-import' });
    expect(drive.files()).toEqual([]);
  });

  it('D3: remote files without their properties, too big or damaged are read safely', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    await learn(a, ['kana:あ']);
    const lines = encodeEvents(a.progress.stored().map((e) => ({ ...e, device: 'phone', id: `p-${e.id}` })));
    await drive.create(eventFileName('phone', '2026-12'), lines, {});
    await drive.create(settingsFileName('tablet'), 'not json', {});
    await drive.create(settingsFileName('watch'), encodeSettings({ settings: DEFAULT_SETTINGS, savedAt: 5 }), {
      savedAt: '5',
    });
    const sizes: SyncPort = {
      ...drive,
      list: async () =>
        (await drive.list()).map((f) => (f.name.includes('watch') ? { ...f, size: MAX_SETTINGS_FILE_BYTES + 1 } : f)),
    };
    const b = createSyncDevice('device-b', sizes);
    expect(await runSync(b)).toMatchObject({ pulledEvents: 2, rejectedLines: 1, skippedFiles: 1, settings: 'kept' });
    drive.calls.length = 0;
    expect(await runSync(b)).toMatchObject({ pulledEvents: 2, changed: false });
    expect(drive.calls).toContain(`download ${eventFileName('phone', '2026-12')}`);
  });

  it('R24: a remote pack without its properties is checked after download, and one over the size limit is rejected', async () => {
    const drive = createMemoryDrive();
    const pack = makeSyntheticPack();
    const older = makeSyntheticPack({ kanji: pack.kanji.slice(0, 1), builtAt: '2026-01-01T00:00:00.000Z' });
    await drive.create(PACK_FILE, JSON.stringify(older), {});
    const a = createSyncDevice('device-a', drive, { pack });
    expect(await runSync(a)).toMatchObject({ pack: 'pushed' });
    expect(drive.files().find((f) => f.name === PACK_FILE)?.appProperties).toEqual({
      packId: pack.packId,
      builtAt: pack.builtAt,
    });
    await drive.update(drive.files()[0] ?? { id: '', name: '', size: 0, appProperties: {} }, JSON.stringify(pack), {});
    expect(await runSync(a)).toMatchObject({ pack: 'same' });
    const big: SyncPort = {
      ...drive,
      list: async () => (await drive.list()).map((f) => ({ ...f, size: MAX_PACK_BYTES + 1 })),
    };
    const b = createSyncDevice('device-b', big);
    expect(await runSync(b)).toMatchObject({ pack: 'rejected' });
    expect(await b.content.getPackInfo()).toBeNull();
  });

  it('D3: two copies of one event file (two tabs created it) are both read, and neither is downloaded again', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    await learn(a, ['kana:あ']);
    await runSync(a);
    // A second tab of device A created the same file name at the same moment, with one more event.
    await learn(a, ['kana:い']);
    const own = a.progress.stored();
    const name = eventFileName('device-a', '2026-12');
    await drive.create(name, encodeEvents(own), { count: String(own.length) });
    expect(drive.files().filter((f) => f.name === name)).toHaveLength(2);
    await runSync(b);
    expect(b.progress.stored()).toHaveLength(own.length);
    drive.calls.length = 0;
    await runSync(b);
    await runSync(b);
    expect(drive.calls.filter((c) => c.startsWith('download'))).toEqual([]);
  });

  it('R24: with two content-pack.json files, every device uses the same one, whatever order Drive lists them in', async () => {
    const drive = createMemoryDrive();
    const reversed: SyncPort = { ...drive, list: async () => (await drive.list()).reverse() };
    const pack = makeSyntheticPack();
    const older = makeSyntheticPack({ lessons: pack.lessons.slice(0, 2), builtAt: '2026-12-01T10:00:00.000Z' });
    // Two devices created the pack file at the same moment.
    await drive.create(PACK_FILE, JSON.stringify(older), { packId: older.packId, builtAt: older.builtAt });
    await drive.create(PACK_FILE, JSON.stringify(pack), { packId: pack.packId, builtAt: pack.builtAt });
    const newest = createSyncDevice('device-b', reversed, { pack });
    const fresh = createSyncDevice('device-c', drive);
    await runSync(newest);
    await runSync(fresh);
    expect((await fresh.content.getPackInfo())?.packId).toBe(pack.packId);
  });

  it('R53, D3: a device that synced a change before its app update reads it after the update', async () => {
    const drive = createMemoryDrive();
    const a = createSyncDevice('device-a', drive);
    const b = createSyncDevice('device-b', drive);
    await learn(a, ['kana:あ']);
    await a.progress.appendEvent({
      id: newId(),
      ts: a.clock.now(),
      device: 'device-a',
      kind: 'scoreSet',
      itemIds: ['kana:い'],
      score: 9,
    });
    await runSync(a);
    // The app before Phase 8 dropped the line it did not know, and noted the whole file as read under its plain name.
    const learnedOnly = a.progress.stored().filter((e) => e.kind !== 'scoreSet');
    await b.progress.appendEvents(learnedOnly);
    const file = eventFileName('device-a', '2026-12');
    await b.state.save({ ...(await b.state.get()), pulled: { [file]: a.progress.stored().length } });
    expect(await runSync(b)).toMatchObject({ changed: true });
    expect(scoreOf(projected(b), 'kana:い')).toBe(9);
    // Once is enough: the next run downloads nothing.
    expect(await runSync(b)).toMatchObject({ pulledEvents: 0, changed: false });
  });
});
