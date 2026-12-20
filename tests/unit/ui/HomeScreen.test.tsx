// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentRepository } from '../../../src/data/contentRepository';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds, TEST_NOW } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');
const hrefOf = (name: string): string | null => screen.getByRole('link', { name }).getAttribute('href');

describe('HomeScreen', () => {
  it('R24: the home page says that no content pack is imported yet and links to the import', async () => {
    renderApp();
    const content = screen.getByRole('region', { name: 'Content' });
    expect(within(content).getByText('Loading…')).toBeDefined();
    expect(await within(content).findByText('No content pack imported yet.')).toBeDefined();
    expect(within(content).queryByText('Loading…')).toBeNull();
    expect(within(content).getByRole('link', { name: 'Import content pack' }).getAttribute('href')).toBe('/import');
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

  it('R1: the home page shows the four categories Kanas, Kanjis, Lessons and Reading', async () => {
    renderApp();
    const list = await screen.findByRole('list', { name: 'Categories' });
    expect(
      within(list)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(['Kanas', 'Kanjis', 'Lessons', 'Reading']);
    expect(screen.getByRole('heading', { level: 1, name: 'Hello Flashcardo' })).toBeDefined();
  });

  it('R2, R4: a tile shows known / total, where known counts learned items with score 8 or more', async () => {
    const log = new EventLog(TEST_NOW - 10 * DAY);
    log.learn('kanji', ['kanji:山', 'kanji:川']);
    log.practice(
      'kanji',
      'quiz',
      Array.from({ length: 8 }, () => ['kanji:山', 'correct'] as const),
    );
    log.practice(
      'kanji',
      'quiz',
      Array.from({ length: 7 }, () => ['kanji:川', 'correct'] as const),
    );
    renderApp({
      repository: createMemoryRepository(clock, makeSyntheticPack()),
      progress: createMemoryProgressRepository(counterIds(), { events: log.events }),
    });
    const kanji = await tile('Kanjis');
    expect(await within(kanji).findByText('1 / 3 known')).toBeDefined();
    const bar = within(kanji).getByRole('progressbar', { name: 'Kanjis known' });
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('3');
    expect(within(await tile('Kanas')).getByText('0 / 228 known')).toBeDefined();
    expect(within(await tile('Lessons')).getByText('0 / 6 known')).toBeDefined();
  });

  it('R3, R51: a tile shows the time since the last session of its category, or Never', async () => {
    const log = new EventLog(TEST_NOW - 2 * DAY - HOUR);
    log.learn('kana', ['kana:あ']);
    renderApp({ progress: createMemoryProgressRepository(counterIds(), { events: log.events }) });
    expect(await within(await tile('Kanas')).findByText('Last activity: 2 days ago')).toBeDefined();
    expect(within(await tile('Kanjis')).getByText('Last activity: Never')).toBeDefined();
    expect(within(await tile('Reading')).getByText('Last activity: Never')).toBeDefined();
  });

  it('R51: a tile has a progress bar and the Learn, Revise and Quiz links of its category', async () => {
    renderApp({ repository: createMemoryRepository(clock, makeSyntheticPack()) });
    for (const [name, category] of [
      ['Kanas', 'kana'],
      ['Kanjis', 'kanji'],
      ['Lessons', 'lesson'],
    ] as const) {
      const t = await tile(name);
      expect(await within(t).findByRole('progressbar', { name: `${name} known` })).toBeDefined();
      for (const [label, mode] of [
        ['Learn', 'learn'],
        ['Revise', 'revise'],
        ['Quiz', 'quiz'],
      ] as const) {
        const link = within(t).getByRole('link', { name: `${label} ${name}` });
        expect(link.textContent).toBe(label);
        expect(link.getAttribute('href')).toBe(`/${mode}/${category}`);
      }
    }
  });

  it('R51: Kanjis and Lessons without a content pack point to the import instead of the buttons', async () => {
    renderApp();
    for (const name of ['Kanjis', 'Lessons']) {
      const t = await tile(name);
      expect(await within(t).findByText(`Import a content pack to study ${name}.`)).toBeDefined();
      expect(within(t).getByRole('link', { name: 'Import content pack' }).getAttribute('href')).toBe('/import');
      expect(within(t).queryByRole('link', { name: `Learn ${name}` })).toBeNull();
    }
    expect(within(await tile('Kanas')).getByRole('link', { name: 'Learn Kanas' })).toBeDefined();
  });

  it('R1, R42: the Reading tile is shown with its buttons disabled until readings arrive', async () => {
    renderApp();
    const reading = await tile('Reading');
    expect(within(reading).getByText('Readings come in a later version.')).toBeDefined();
    for (const name of ['New reading', 'Redo']) {
      expect(within(reading).getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true);
    }
  });

  it('R2: a progress log that cannot be read is shown instead of the tiles', async () => {
    renderApp({
      progress: {
        ...createMemoryProgressRepository(counterIds()),
        listEvents: () => Promise.reject(new Error('the database is blocked')),
      },
    });
    expect((await screen.findByText(/Could not read your progress/)).textContent).toBe(
      'Could not read your progress: the database is blocked',
    );
  });
});

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

async function tile(name: string): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: 'Categories' });
  return within(list).getByRole('article', { name });
}
