// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UpdatePrompt } from '../../../src/ui/updatePrompt';
import { renderApp } from '../../support/render-app';

afterEach(() => {
  cleanup();
});

describe('routes', () => {
  it('R24: the version label and the update banner appear on every screen', async () => {
    const update: UpdatePrompt = { visible: true, updating: false, update: vi.fn(), later: vi.fn() };
    for (const path of ['/', '/no/such/page']) {
      renderApp({ path, update, versionLabel: 'v1.2.3' });
      expect(screen.getByTestId('version-label').textContent).toBe('v1.2.3');
      expect(screen.getByRole('status').textContent).toContain('Update available');
      if (path === '/') await screen.findByText('No content pack imported yet.');
      cleanup();
    }
  });

  it('R24: an unknown address shows "Page not found" with a link home', async () => {
    const { router } = renderApp({ path: '/no/such/page' });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: 'Go to the home page' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Hello Flashcardo' })).toBeDefined();
    expect(router.state.location.pathname).toBe('/');
    await screen.findByText('No content pack imported yet.');
  });

  it('R24: the main navigation links to Home, Browse, Settings and Import', async () => {
    renderApp();
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const links = within(nav).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Home', '/'],
      ['Browse', '/browse/kana'],
      ['Settings', '/settings'],
      ['Import', '/import'],
    ]);
    await screen.findByText('No content pack imported yet.');
  });
});
