// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { PACK_NEEDS_IMPORT_NOTE, type SyncStatus } from '../../../src/sync/controller';
import { createFakeSync } from '../../support/fake-sync';
import { renderApp } from '../../support/render-app';
import { fixedClock, TEST_NOW } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

async function openSettings(status: SyncStatus) {
  const sync = createFakeSync(status);
  renderApp({ path: '/settings', sync, clock: fixedClock(TEST_NOW) });
  const section = await screen.findByRole('region', { name: 'Google Drive sync' });
  return { sync, section: within(section) };
}

describe('Settings: Google Drive sync', () => {
  it('D3: Settings shows Connect Google Drive when disconnected, and connecting calls the controller', async () => {
    const { sync, section } = await openSettings({ state: 'disconnected', message: null });
    expect(
      section.getByText(
        'Keep your progress, settings and content pack the same on all your devices. Flashcardo uses a hidden app folder in your Google Drive and cannot see your other files.',
      ),
    ).toBeDefined();
    expect(section.queryByRole('button', { name: 'Disconnect' })).toBeNull();
    fireEvent.click(section.getByRole('button', { name: 'Connect Google Drive' }));
    expect(sync.calls).toEqual(['prepareConnect', 'connect']);
  });

  it('D3: a connect that failed says why and keeps Connect Google Drive', async () => {
    const { section } = await openSettings({ state: 'disconnected', message: 'This device is offline.' });
    expect(section.getByText('Could not connect: This device is offline.')).toBeDefined();
    expect(section.getByRole('button', { name: 'Connect Google Drive' })).toBeDefined();
    expect(section.queryByRole('button', { name: 'Sync now' })).toBeNull();
    expect(section.queryByRole('button', { name: 'Disconnect' })).toBeNull();
  });

  it('D3: Settings shows the last sync time, Sync now and Disconnect when connected', async () => {
    const { sync, section } = await openSettings({ state: 'ok', lastSyncedAt: TEST_NOW - 5 * 60_000, note: null });
    expect(section.getByText('Last synced: 5 minutes ago.')).toBeDefined();
    fireEvent.click(section.getByRole('button', { name: 'Sync now' }));
    fireEvent.click(section.getByRole('button', { name: 'Disconnect' }));
    expect(sync.calls).toEqual(['syncNow', 'disconnect']);
    sync.setStatus({ state: 'ok', lastSyncedAt: TEST_NOW, note: PACK_NEEDS_IMPORT_NOTE });
    expect(await section.findByText(PACK_NEEDS_IMPORT_NOTE)).toBeDefined();
    sync.setStatus({ state: 'needs-tap', lastSyncedAt: null });
    expect(await section.findByText('Connected to Google Drive. Tap Sync now to sync.')).toBeDefined();
    sync.setStatus({ state: 'syncing', lastSyncedAt: null });
    expect(await section.findByText('Syncing…')).toBeDefined();
    expect(section.getByRole<HTMLButtonElement>('button', { name: 'Sync now' }).disabled).toBe(true);
    expect(section.getByRole<HTMLButtonElement>('button', { name: 'Disconnect' }).disabled).toBe(true);
  });

  it('D3: Settings says sync is not set up when the build has no client id', async () => {
    const { section } = await openSettings({ state: 'off' });
    expect(section.getByText('Sync is not set up in this version of the app.')).toBeDefined();
    expect(section.queryByRole('button')).toBeNull();
  });

  it('D3: a failed sync is shown with its message, and the progress is said to stay on this device', async () => {
    const { sync, section } = await openSettings({
      state: 'error',
      message: 'Rate limit exceeded.',
      lastSyncedAt: null,
    });
    expect(
      section.getByText(
        'Sync failed: Rate limit exceeded. Your progress stays on this device and is sent at the next sync.',
      ),
    ).toBeDefined();
    fireEvent.click(section.getByRole('button', { name: 'Sync now' }));
    expect(sync.calls).toEqual(['syncNow']);
  });
});
