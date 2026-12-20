// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createFakeSync } from '../../support/fake-sync';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds, fixedClock, TEST_NOW } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const line = async () => within(await screen.findByTestId('sync-line'));

describe('Home: sync status line', () => {
  it('D3: the Home status line shows each sync state, and Sync now calls the controller', async () => {
    const sync = createFakeSync({ state: 'off' });
    renderApp({ path: '/', sync, clock: fixedClock(TEST_NOW) });
    await screen.findByRole('list', { name: 'Categories' });
    expect(screen.queryByTestId('sync-line')).toBeNull();
    act(() => {
      sync.setStatus({ state: 'disconnected', message: null });
    });
    const link = (await line()).getByRole('link', { name: 'Sync your devices with Google Drive' });
    expect(link.getAttribute('href')).toBe('/settings');
    act(() => {
      sync.setStatus({ state: 'needs-tap', lastSyncedAt: null });
    });
    expect((await line()).getByText('Not synced yet on this visit.')).toBeDefined();
    fireEvent.click((await line()).getByRole('button', { name: 'Sync now' }));
    expect(sync.calls).toEqual(['syncNow']);
    act(() => {
      sync.setStatus({ state: 'syncing', lastSyncedAt: null });
    });
    expect((await line()).getByText('Syncing…')).toBeDefined();
    expect((await line()).queryByRole('button')).toBeNull();
    act(() => {
      sync.setStatus({ state: 'ok', lastSyncedAt: TEST_NOW - 2 * 3_600_000, note: null });
    });
    expect((await line()).getByText('Synced 2 hours ago.')).toBeDefined();
    act(() => {
      sync.setStatus({ state: 'error', message: 'No connection to Google Drive.', lastSyncedAt: null });
    });
    expect((await line()).getByText('Sync failed: No connection to Google Drive.')).toBeDefined();
    expect((await line()).getByRole('button', { name: 'Sync now' })).toBeDefined();
  });

  it('D3: after a sync that changed data, the Home tiles show the new progress without a reload', async () => {
    const progress = createMemoryProgressRepository(counterIds('device'));
    const sync = createFakeSync({ state: 'ok', lastSyncedAt: TEST_NOW, note: null });
    renderApp({ path: '/', sync, progress, clock: fixedClock(TEST_NOW) });
    const kanas = await screen.findByRole('article', { name: 'Kanas' });
    expect(within(kanas).getByText('Last activity: Never')).toBeDefined();
    const log = new EventLog(TEST_NOW - 3 * 60_000); // the learned event is 178 s old
    log.learn('kana', ['kana:あ']);
    await progress.appendEvents(log.events);
    act(() => {
      sync.bump();
    });
    expect(await within(kanas).findByText('Last activity: 2 minutes ago')).toBeDefined();
  });
});
