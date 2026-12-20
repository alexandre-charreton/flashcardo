import { describe, expect, it } from 'vitest';
import { INITIAL_SYNC_STATE, type SyncStateRepository } from '../../../src/data/syncStateRepository';
import {
  createSyncController,
  PACK_NEEDS_IMPORT_NOTE,
  TokenPopupError,
  type SyncController,
} from '../../../src/sync/controller';
import { SyncAuthError, SyncRemoteError, type SyncPort } from '../../../src/sync/port';
import { eventFileName } from '../../../src/sync/remoteFiles';
import { createSessionRecorder } from '../../../src/ui/study/recorder';
import { createFakeTokens, type FakeTokens } from '../../support/fake-tokens';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryDrive, type MemoryDrive } from '../../support/memory-drive';
import { createMemoryRepository } from '../../support/memory-repository';
import { createSyncDevice, type SyncDevice } from '../../support/sync-device';

const NOW = Date.UTC(2026, 11, 20, 9);

interface Setup {
  readonly controller: SyncController;
  readonly device: SyncDevice;
  readonly drive: MemoryDrive;
  readonly tokens: FakeTokens;
  readonly tokensSeen: string[];
  online: boolean;
}

function setup(
  opts: {
    tokens?: FakeTokens | null;
    drive?: MemoryDrive;
    port?: (drive: MemoryDrive) => SyncPort;
    state?: (base: SyncStateRepository) => SyncStateRepository;
  } = {},
): Setup {
  const drive = opts.drive ?? createMemoryDrive();
  const device = createSyncDevice('device-a', drive, { now: NOW });
  const tokens = opts.tokens === undefined ? createFakeTokens() : opts.tokens;
  const tokensSeen: string[] = [];
  const s: Setup = {
    device,
    drive,
    tokens: tokens ?? createFakeTokens(),
    tokensSeen,
    online: true,
    controller: createSyncController({
      tokens,
      makePort: (accessToken) => {
        const port = opts.port ? opts.port(drive) : drive;
        return {
          ...port,
          list: () => {
            tokensSeen.push(accessToken());
            return port.list();
          },
        };
      },
      progress: device.progress,
      content: device.content,
      state: opts.state ? opts.state(device.state) : device.state,
      clock: device.clock,
      isOnline: () => s.online,
    }),
  };
  return s;
}

/** Lets the controller's promise chains settle. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

async function learnOn(device: SyncDevice): Promise<void> {
  const recorder = createSessionRecorder(
    {
      progress: device.progress,
      clock: device.clock,
      newId: () => `e-${String(Math.floor(device.clock.now()))}-${String(device.progress.stored().length)}`,
      device: device.deviceId,
    },
    'kana',
    'learn',
  );
  await recorder.start();
  await recorder.learned(['kana:あ']);
}

describe('sync controller', () => {
  it('D3: without a client id the status is off and nothing runs', async () => {
    const { controller, drive } = setup({ tokens: null });
    expect(controller.getStatus()).toEqual({ state: 'off' });
    await controller.start();
    controller.requestSync();
    await controller.syncNow();
    await controller.connect();
    await settle();
    expect(controller.getStatus()).toEqual({ state: 'off' });
    expect(drive.calls).toEqual([]);
  });

  it('D3: connect asks for consent, stores the token and runs a sync to ok', async () => {
    const { controller, device, tokens, tokensSeen, drive } = setup();
    await controller.start();
    expect(controller.getStatus()).toEqual({ state: 'disconnected', message: null });
    expect(tokens.calls).toEqual([]);
    await learnOn(device);
    const seen: string[] = [];
    controller.subscribe(() => seen.push(controller.getStatus().state));
    await controller.connect();
    expect(tokens.calls).toEqual(['request consent']);
    expect(seen).toEqual(['syncing', 'ok']);
    expect(controller.getStatus()).toEqual({ state: 'ok', lastSyncedAt: NOW, note: null });
    expect(tokensSeen).toEqual(['token-1']);
    expect(await device.state.get()).toMatchObject({
      connected: true,
      token: { accessToken: 'token-1', expiresAt: NOW + 3_600_000 },
      lastSyncedAt: NOW,
    });
    expect(drive.files().map((f) => f.name)).toEqual([eventFileName('device-a', '2026-12')]);
  });

  it('D3: at start a stored valid token syncs at once; an expired one gives needs-tap and opens no popup', async () => {
    const valid = setup();
    await valid.device.state.save({
      ...INITIAL_SYNC_STATE,
      connected: true,
      token: { accessToken: 'kept', expiresAt: NOW + 120_000 },
    });
    await valid.controller.start();
    expect(valid.controller.getStatus()).toMatchObject({ state: 'ok' });
    expect(valid.tokensSeen).toEqual(['kept']);
    expect(valid.tokens.calls).toEqual(['preload']);

    const expired = setup();
    await expired.device.state.save({
      ...INITIAL_SYNC_STATE,
      connected: true,
      token: { accessToken: 'old', expiresAt: NOW + 59_000 },
      lastSyncedAt: NOW - 1000,
    });
    await expired.controller.start();
    expect(expired.controller.getStatus()).toEqual({ state: 'needs-tap', lastSyncedAt: NOW - 1000 });
    expired.controller.requestSync();
    await settle();
    expect(expired.tokens.calls).toEqual(['preload']);
    expect(expired.drive.calls).toEqual([]);
    await expired.controller.syncNow();
    expect(expired.tokens.calls).toEqual(['preload', 'request auto']);
    expect(expired.controller.getStatus()).toMatchObject({ state: 'ok' });
  });

  it('D3: a trigger during a run queues exactly one more run', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let lists = 0;
    const s = setup({
      port: (drive) => ({
        ...drive,
        list: async () => {
          lists += 1;
          if (lists === 1) await gate;
          return drive.list();
        },
      }),
    });
    await s.controller.start();
    const first = s.controller.connect();
    await settle();
    expect(s.controller.getStatus().state).toBe('syncing');
    s.controller.requestSync();
    s.controller.requestSync();
    s.controller.requestSync();
    release();
    await first;
    await settle();
    expect(lists).toBe(2);
    expect(s.controller.getStatus().state).toBe('ok');
  });

  it('D3: a 401 during a run clears the token and asks for a tap', async () => {
    const s = setup({ port: (drive) => ({ ...drive, list: () => Promise.reject(new SyncAuthError('expired')) }) });
    await s.controller.start();
    await s.controller.connect();
    expect(s.controller.getStatus()).toEqual({ state: 'needs-tap', lastSyncedAt: null });
    expect(await s.device.state.get()).toMatchObject({ connected: true, token: null });
  });

  it('D3: a failed run shows the error and keeps the last sync time; the next trigger tries again', async () => {
    const s = setup();
    await s.controller.start();
    await s.controller.connect();
    s.drive.failNext(new SyncRemoteError('Rate limit exceeded.', 403));
    s.device.clock.set(NOW + 60_000);
    s.controller.requestSync();
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'error', message: 'Rate limit exceeded.', lastSyncedAt: NOW });
    s.controller.requestSync();
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'ok', lastSyncedAt: NOW + 60_000, note: null });
  });

  it('D3: offline, background triggers do nothing and Sync now says the device is offline', async () => {
    const s = setup();
    await s.controller.start();
    await s.controller.connect();
    s.online = false;
    s.drive.calls.length = 0;
    s.controller.requestSync();
    await settle();
    expect(s.drive.calls).toEqual([]);
    expect(s.controller.getStatus().state).toBe('ok');
    await s.controller.syncNow();
    expect(s.controller.getStatus()).toEqual({ state: 'error', message: 'This device is offline.', lastSyncedAt: NOW });
    expect(s.drive.calls).toEqual([]);
  });

  it('D3: connecting while offline says the device is offline, opens no popup and stays disconnected', async () => {
    const s = setup();
    await s.controller.start();
    s.online = false;
    await s.controller.connect();
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: 'This device is offline.' });
    expect(s.tokens.calls).toEqual([]);
  });

  it('D3: a listener that unsubscribed is not called again', async () => {
    const s = setup();
    let calls = 0;
    const unsubscribe = s.controller.subscribe(() => {
      calls += 1;
    });
    await s.controller.start();
    expect(calls).toBe(1);
    unsubscribe();
    await s.controller.connect();
    expect(calls).toBe(1);
  });

  it('D3: a popup that is blocked or closed asks for another tap', async () => {
    const s = setup();
    await s.device.state.save({ ...INITIAL_SYNC_STATE, connected: true });
    await s.controller.start();
    s.tokens.next(new TokenPopupError('The Google window was closed.'));
    await s.controller.syncNow();
    expect(s.controller.getStatus()).toEqual({ state: 'needs-tap', lastSyncedAt: null });
    const fresh = setup();
    await fresh.controller.start();
    fresh.tokens.next(new TokenPopupError('blocked'));
    await fresh.controller.connect();
    expect(fresh.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
    fresh.tokens.next(new Error('Google Drive access was not granted.'));
    await fresh.controller.connect();
    expect(fresh.controller.getStatus()).toEqual({
      state: 'disconnected',
      message: 'Google Drive access was not granted.',
    });
    expect(await fresh.device.state.get()).toMatchObject({ connected: false });
  });

  it('D3: a run that changed local data raises the revision; one that did not leaves it', async () => {
    const drive = createMemoryDrive();
    const other = createSyncDevice('device-b', drive, { now: NOW });
    await learnOn(other);
    const { runSync } = await import('../../../src/sync/engine');
    await runSync(other);
    const s = setup({ drive });
    await s.controller.start();
    const revisions: number[] = [];
    s.controller.subscribe(() => revisions.push(s.controller.getRevision()));
    await s.controller.connect();
    expect(s.controller.getRevision()).toBe(1);
    s.controller.requestSync();
    await settle();
    expect(s.controller.getRevision()).toBe(1);
  });

  it('R24: a pack that needs another import shows the note in the ok status', async () => {
    const s = setup();
    const content = createMemoryRepository(() => new Date(NOW), makeSyntheticPack());
    const controller = createSyncController({
      tokens: s.tokens,
      makePort: () => s.drive,
      progress: s.device.progress,
      content: { ...content, getPackText: () => Promise.resolve(null) },
      state: s.device.state,
      clock: s.device.clock,
      isOnline: () => true,
    });
    await controller.start();
    await controller.connect();
    expect(controller.getStatus()).toEqual({ state: 'ok', lastSyncedAt: NOW, note: PACK_NEEDS_IMPORT_NOTE });
  });

  it('D3: disconnect revokes the token and forgets the connection, and local data stays', async () => {
    const s = setup();
    await s.controller.start();
    await learnOn(s.device);
    await s.controller.connect();
    await s.controller.disconnect();
    expect(s.tokens.calls).toEqual(['request consent', 'revoke token-1']);
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
    expect(await s.device.state.get()).toEqual(INITIAL_SYNC_STATE);
    expect(s.device.progress.stored()).toHaveLength(2);
    s.controller.requestSync();
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
  });

  it('D3: a run that fails while saving the sync state ends, and a later tap syncs again', async () => {
    let failSave = false;
    let lists = 0;
    const s = setup({
      port: (drive) => ({
        ...drive,
        list: () => {
          lists += 1;
          return lists === 2 ? Promise.reject(new SyncAuthError('expired')) : drive.list();
        },
      }),
      state: (base) => ({
        get: () => base.get(),
        save: (next) => (failSave ? Promise.reject(new Error('The database is closed.')) : base.save(next)),
      }),
    });
    await s.controller.start();
    await s.controller.connect();
    failSave = true;
    s.controller.requestSync();
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'error', message: 'The database is closed.', lastSyncedAt: NOW });
    failSave = false;
    await s.controller.syncNow();
    expect(s.controller.getStatus()).toEqual({ state: 'ok', lastSyncedAt: NOW, note: null });
    expect(lists).toBe(3);
  });

  it('D3: a Google window answered after Disconnect does not connect the device again', async () => {
    const s = setup();
    await s.device.state.save({ ...INITIAL_SYNC_STATE, connected: true });
    await s.controller.start();
    let grant: (g: { accessToken: string; expiresInSeconds: number }) => void = () => undefined;
    s.tokens.next(new Promise((resolve) => (grant = resolve)));
    const tap = s.controller.syncNow();
    await settle();
    await s.controller.disconnect();
    grant({ accessToken: 'late', expiresInSeconds: 3600 });
    await tap;
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
    expect(await s.device.state.get()).toEqual(INITIAL_SYNC_STATE);
    expect(s.drive.calls).toEqual([]);
    expect(s.tokens.calls).toContain('revoke late');
  });

  it('D3: Disconnect during a run waits for it, and the run does not write its state back', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const s = setup({
      port: (drive) => ({
        ...drive,
        list: async () => {
          await gate;
          return drive.list();
        },
      }),
    });
    await s.controller.start();
    await learnOn(s.device);
    const tap = s.controller.connect();
    await settle();
    expect(s.controller.getStatus().state).toBe('syncing');
    const leaving = s.controller.disconnect();
    release();
    await Promise.all([tap, leaving]);
    await settle();
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
    expect(await s.device.state.get()).toEqual(INITIAL_SYNC_STATE);
  });

  it('D3: Disconnect does not wait for Google to answer the revoke', async () => {
    const s = setup();
    await s.controller.start();
    await s.controller.connect();
    s.tokens.revoke = () => new Promise<void>(() => undefined);
    await s.controller.disconnect();
    expect(s.controller.getStatus()).toEqual({ state: 'disconnected', message: null });
  });

  it("D3: preparing to connect loads Google's script, so the tap can open the window at once", () => {
    const s = setup();
    s.controller.prepareConnect();
    expect(s.tokens.calls).toEqual(['preload']);
    const off = setup({ tokens: null });
    off.controller.prepareConnect();
    expect(off.controller.getStatus()).toEqual({ state: 'off' });
  });
});
