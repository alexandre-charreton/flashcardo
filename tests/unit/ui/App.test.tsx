// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NO_UPDATE, type UpdatePrompt } from '../../../src/ui/updatePrompt';
import { renderApp } from '../../support/render-app';

afterEach(() => {
  cleanup();
});

// The home page reads the stored pack asynchronously: each test waits for it, so no update happens after the test.
const settled = () => screen.findByText('No content pack imported yet.');

describe('App', () => {
  it('US-1.1.1: the home page shows the title Hello Flashcardo and the version label', async () => {
    renderApp({ versionLabel: 'v9.8.7', update: NO_UPDATE });
    expect(screen.getByRole('heading', { level: 1, name: 'Hello Flashcardo' })).toBeDefined();
    expect(screen.getByTestId('version-label').textContent).toBe('v9.8.7');
    await settled();
  });

  it('US-1.4.6: with no newer version the home page shows no banner', async () => {
    renderApp({ versionLabel: 'v9.8.7', update: NO_UPDATE });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Update available')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(NO_UPDATE.update()).toBeUndefined();
    expect(NO_UPDATE.later()).toBeUndefined();
    await settled();
  });

  it('US-1.4.2: the home page keeps showing the running version label while the banner is visible', async () => {
    const update: UpdatePrompt = { visible: true, updating: false, update: vi.fn(), later: vi.fn() };
    renderApp({ versionLabel: 'v9.8.7', update });
    expect(screen.getByRole('status').textContent).toContain('Update available');
    expect(screen.getByTestId('version-label').textContent).toBe('v9.8.7');
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(update.update).toHaveBeenCalledTimes(1);
    expect(update.later).toHaveBeenCalledTimes(1);
    await settled();
  });
});
