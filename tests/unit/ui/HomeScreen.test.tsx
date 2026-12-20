// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentRepository } from '../../../src/data/contentRepository';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';

afterEach(() => {
  cleanup();
});

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');
const hrefOf = (name: string): string | null => screen.getByRole('link', { name }).getAttribute('href');

describe('HomeScreen', () => {
  it('R24: the home page says that no content pack is imported yet and links to the import', async () => {
    renderApp();
    expect(screen.getByRole('heading', { level: 2, name: 'Content' })).toBeDefined();
    expect(screen.getByText('Loading…')).toBeDefined();
    expect(await screen.findByText('No content pack imported yet.')).toBeDefined();
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(hrefOf('Import content pack')).toBe('/import');
    expect(hrefOf('Browse items')).toBe('/browse/kana');
  });

  it("R24: the home page shows the stored pack's kanji and Lessons counts and build date", async () => {
    renderApp({ repository: createMemoryRepository(clock, makeSyntheticPack()) });
    expect(await screen.findByText('Content pack: 3 kanji, 6 Lessons items · built 2026-12-19')).toBeDefined();
    expect(hrefOf('Browse items')).toBe('/browse/kana');
    expect(hrefOf('Import another pack')).toBe('/import');
    expect(screen.queryByText('No content pack imported yet.')).toBeNull();
  });

  it('R24: a storage error is shown instead of the content status', async () => {
    const broken: ContentRepository = {
      ...createMemoryRepository(clock),
      getPackInfo: () => Promise.reject(new Error('the database is blocked')),
    };
    renderApp({ repository: broken });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not read the stored content: the database is blocked',
    );
    expect(screen.queryByText('No content pack imported yet.')).toBeNull();
  });

  it('R24: a storage error that is not an Error object is shown as text', async () => {
    const broken: ContentRepository = {
      ...createMemoryRepository(clock),
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the case under test
      getPackInfo: () => Promise.reject('quota exceeded'),
    };
    renderApp({ repository: broken });
    expect((await screen.findByRole('alert')).textContent).toBe('Could not read the stored content: quota exceeded');
  });
});
