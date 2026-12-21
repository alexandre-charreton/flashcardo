// @vitest-environment jsdom
/** One `h1` on every session screen, for screen readers and headings navigation (T-7-06 accessibility check). */
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProgressEvent } from '../../../src/domain/events';
import { KANA_ITEMS } from '../../../src/content/kana';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const kanaIds = KANA_ITEMS.map((k) => k.id);
const learned = (ids: readonly string[]): readonly ProgressEvent[] => {
  const log = new EventLog();
  log.learn('kana', ids);
  return log.events;
};

/** Opens a session address, waits for `text`, and returns every h1. */
async function headings(path: string, text: string | RegExp, events: readonly ProgressEvent[] = []) {
  renderApp({ path, progress: createMemoryProgressRepository(counterIds(), { events }) });
  await screen.findByText(text);
  return screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent);
}

describe('session headings', () => {
  it('Phase 7 accessibility: Learn cards and questions have one h1 naming the session', async () => {
    expect(await headings('/learn/kana', 'Card 1 of 5')).toEqual(['Learn Kanas']);
    cleanup();
    expect(await headings('/revise/kana', 'Question 1 of 5', learned(kanaIds.slice(0, 5)))).toEqual(['Revise Kanas']);
    cleanup();
    expect(await headings('/quiz/kana', 'Question 1 of 5', learned(kanaIds.slice(0, 5)))).toEqual(['Quiz Kanas']);
  });

  it('Phase 7 accessibility: a session that cannot start has one h1 too', async () => {
    expect(await headings('/quiz/kana', 'Learn some items first.')).toEqual(['Quiz Kanas']);
    cleanup();
    expect(await headings('/learn/kana', 'You have learned every item in Kanas.', learned(kanaIds))).toEqual([
      'Learn Kanas',
    ]);
    cleanup();
    expect(await headings('/learn/kanji', 'Import a content pack to study Kanjis.')).toEqual(['Learn Kanjis']);
    cleanup();
    expect(await headings('/revise/lesson', 'Import a content pack to study Lessons.')).toEqual(['Revise Lessons']);
  });
});
