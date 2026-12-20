// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { ProgressEvent } from '../../../src/domain/events';
import { createFakeSync } from '../../support/fake-sync';
import { EventLog } from '../../support/make-events';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';
import { counterIds, fixedClock, TEST_NOW } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const FIRST = 'reading:1-literacy-7';
const SECOND = 'reading:3-literacy-10';
const HOUR = 3_600_000;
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

function home(events: readonly ProgressEvent[] = [], withPack = true) {
  const progress = createMemoryProgressRepository(counterIds('device'), { events });
  const sync = createFakeSync();
  const app = renderApp({
    repository: createMemoryRepository(() => new Date(TEST_NOW), withPack ? makeSyntheticPack() : undefined),
    progress,
    sync,
    clock: fixedClock(),
  });
  return { ...app, progress, sync };
}

async function readingTile(): Promise<HTMLElement> {
  const list = await screen.findByRole('list', { name: 'Categories' });
  return within(list).getByRole('article', { name: 'Reading' });
}

describe('ReadingTile', () => {
  it('R42: the Reading tile shows known / total, the bar, the last activity, New reading and Redo', async () => {
    home([
      unlocked([FIRST, SECOND]),
      attempt(FIRST, 4, 5, TEST_NOW - 2 * HOUR),
      attempt(SECOND, 1, 2, TEST_NOW - HOUR),
    ]);
    const tile = await readingTile();
    expect(await within(tile).findByText('1 / 2 known')).toBeDefined();
    const bar = within(tile).getByRole('progressbar', { name: 'Reading known' });
    expect(bar.getAttribute('aria-valuenow')).toBe('1');
    expect(bar.getAttribute('aria-valuemax')).toBe('2');
    expect(within(tile).getByText('Last activity: 1 hour ago')).toBeDefined();
    expect(within(tile).getByRole('link', { name: 'New reading' }).getAttribute('href')).toBe('/reading/next');
    expect(within(tile).getByRole('link', { name: 'Redo' }).getAttribute('href')).toBe('/reading/redo');
  });

  it('R42: Redo lists the done readings with their latest percent; with none it is disabled', async () => {
    home([unlocked([FIRST])]);
    const tile = await readingTile();
    expect(await within(tile).findByText('0 / 2 known')).toBeDefined();
    expect(within(tile).getByText('Last activity: Never')).toBeDefined();
    expect(within(tile).getByRole<HTMLButtonElement>('button', { name: 'Redo' }).disabled).toBe(true);
    expect(within(tile).queryByRole('link', { name: 'Redo' })).toBeNull();
  });

  it('R1, R42: without readings the tile points to the import', async () => {
    home([], false);
    const tile = await readingTile();
    expect(await within(tile).findByText('Import a content pack to study Reading.')).toBeDefined();
    expect(within(tile).getByRole('link', { name: 'Import content pack' }).getAttribute('href')).toBe('/import');
    expect(within(tile).queryByRole('link', { name: 'New reading' })).toBeNull();
  });

  it('R39: new unlocks are recorded once and synced', async () => {
    // Every kana and the lesson 1 item learned: the lesson 1 reading unlocks, the lesson 3 one does not.
    const log = new EventLog(TEST_NOW - HOUR);
    log.learn(
      'kana',
      KANA_ITEMS.map((k) => k.id),
    );
    const lessonOne = makeSyntheticPack()
      .lessons.filter((i) => i.lesson === 1)
      .map((i) => i.id);
    log.learn('lesson', lessonOne);
    const first = home(log.events);
    const records = () => first.progress.stored().filter((e) => e.kind === 'readingUnlocked');
    await waitFor(() => {
      expect(records()).toHaveLength(1);
    });
    expect(records()[0]).toMatchObject({ readingIds: [FIRST], ts: TEST_NOW });
    await waitFor(() => {
      expect(first.sync.calls).toContain('requestSync');
    });
    const stored = first.progress.stored();
    cleanup();

    // A second load finds the unlock recorded and writes nothing.
    const second = home(stored);
    expect(await within(await readingTile()).findByText('0 / 2 known')).toBeDefined();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(second.progress.stored().filter((e) => e.kind === 'readingUnlocked')).toHaveLength(1);
    expect(second.sync.calls).not.toContain('requestSync');
  });
});
