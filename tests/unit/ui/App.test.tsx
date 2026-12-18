// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/ui/App';
import { NO_UPDATE, type UpdatePrompt } from '../../../src/ui/updatePrompt';

afterEach(() => {
  cleanup();
});

describe('App', () => {
  it('US-1.1.1: the home page shows the title Hello Flashcardo and the version label', () => {
    render(<App versionLabel="v9.8.7" update={NO_UPDATE} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello Flashcardo' })).toBeDefined();
    expect(screen.getByTestId('version-label').textContent).toBe('v9.8.7');
  });

  it('US-1.4.6: with no newer version the home page shows no banner', () => {
    render(<App versionLabel="v9.8.7" update={NO_UPDATE} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Update available')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
    expect(NO_UPDATE.update()).toBeUndefined();
    expect(NO_UPDATE.later()).toBeUndefined();
  });

  it('US-1.4.2: the home page keeps showing the running version label while the banner is visible', () => {
    const update: UpdatePrompt = { visible: true, updating: false, update: vi.fn(), later: vi.fn() };
    render(<App versionLabel="v9.8.7" update={update} />);
    expect(screen.getByRole('status').textContent).toContain('Update available');
    expect(screen.getByTestId('version-label').textContent).toBe('v9.8.7');
    fireEvent.click(screen.getByRole('button', { name: 'Update' }));
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(update.update).toHaveBeenCalledTimes(1);
    expect(update.later).toHaveBeenCalledTimes(1);
  });
});
