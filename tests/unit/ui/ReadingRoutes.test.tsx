// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProgressEvent } from '../../../src/domain/events';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';
import { counterIds, TEST_NOW } from '../../support/study-services';
import { lockText } from '../../../src/ui/reading/lockText';

afterEach(() => {
  cleanup();
});

const FIRST = 'reading:1-literacy-7';
const SECOND = 'reading:3-literacy-10';
const attempt = (readingId: string, correct: number, counted: number, ts: number): ProgressEvent => ({
  id: `a-${readingId}-${String(ts)}`,
  ts,
  device: 'pc',
  kind: 'readingAttempt',
  readingId,
  correct,
  counted,
});
const unlocked = (ids: readonly string[]): ProgressEvent => ({
  id: 'u-1',
  ts: 1,
  device: 'pc',
  kind: 'readingUnlocked',
  readingIds: ids,
});

function open(path: string, events: readonly ProgressEvent[] = [], withPack = true) {
  return renderApp({
    path,
    repository: createMemoryRepository(() => new Date(TEST_NOW), withPack ? makeSyntheticPack() : undefined),
    progress: createMemoryProgressRepository(counterIds('device'), { events }),
  });
}

describe('reading routes', () => {
  it('R39: a locked reading shows how many items are still to learn per category', () => {
    expect(lockText(4, { kana: 20, kanji: 12, lesson: 40 })).toBe(
      'Lesson 4: Kanas: 20, Kanjis: 12, Lessons: 40 to learn.',
    );
  });

  it('R42: New reading opens the first unlocked reading without a finished attempt; with none it says what is missing', async () => {
    const opened = open('/reading/next', [unlocked([FIRST, SECOND]), attempt(FIRST, 1, 2, 10)]);
    expect(await screen.findByRole('heading', { level: 1, name: 'A synthetic walk by the river' })).toBeDefined();
    expect(opened.router.state.location.pathname).toBe(`/reading/${encodeURIComponent(SECOND)}`);
    cleanup();

    open('/reading/next', [unlocked([FIRST]), attempt(FIRST, 1, 2, 10)]);
    expect(await screen.findByRole('heading', { level: 1, name: 'No new reading yet' })).toBeDefined();
    expect(screen.getByText('Lesson 3: Kanas: 228, Kanjis: 2, Lessons: 4 to learn.')).toBeDefined();
    cleanup();

    open('/reading/next', [unlocked([FIRST, SECOND]), attempt(FIRST, 1, 2, 10), attempt(SECOND, 2, 2, 20)]);
    expect(await screen.findByText('You have done every reading.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Redo a reading' }).getAttribute('href')).toBe('/reading/redo');
    cleanup();

    open('/reading/next', [], false);
    expect(await screen.findByText('Import a content pack to read.')).toBeDefined();
  });

  it('R42: Redo lists the done readings with their latest percent, in Genki order', async () => {
    open('/reading/redo', [
      unlocked([FIRST, SECOND]),
      attempt(SECOND, 1, 2, 10),
      attempt(FIRST, 1, 2, 20),
      attempt(FIRST, 9, 10, 30),
    ]);
    const list = await screen.findByRole('list', { name: 'Done readings' });
    const links = within(list).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'A synthetic self-introductionLesson 1, 90 %',
      'A synthetic walk by the riverLesson 3, 50 %',
    ]);
    expect(links[0]?.getAttribute('href')).toBe(`/reading/${encodeURIComponent(FIRST)}`);
    cleanup();

    open('/reading/redo', [unlocked([FIRST])]);
    expect(await screen.findByText('No reading has a finished attempt yet.')).toBeDefined();
  });

  it('R2: Browse lists every reading with its state', async () => {
    open('/browse/reading', [unlocked([FIRST]), attempt(FIRST, 4, 5, 10)]);
    const list = await screen.findByRole('list', { name: 'Readings' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(screen.getByText('2 items')).toBeDefined();
    const done = within(rows[0] as HTMLElement).getByRole('link');
    expect(done.getAttribute('href')).toBe(`/reading/${encodeURIComponent(FIRST)}`);
    expect(done.textContent).toContain('A synthetic self-introduction');
    expect(done.textContent).toContain('80 %');
    expect(within(rows[1] as HTMLElement).queryByRole('link')).toBeNull();
    expect(done.textContent).toBe('A synthetic self-introductionLesson 1: 80 %, known');
    expect(rows[1]?.textContent).toBe(
      'A synthetic walk by the riverLesson 3: Kanas: 228, Kanjis: 2, Lessons: 4 to learn.',
    );
    cleanup();

    open('/browse/reading', [unlocked([FIRST])]);
    const fresh = await screen.findByRole('list', { name: 'Readings' });
    expect(within(fresh).getAllByRole('listitem')[0]?.textContent).toContain('New');
    cleanup();

    open('/browse/reading', [], false);
    expect(await screen.findByText(/Import a content pack to see these items\./)).toBeDefined();
  });
});
