// @vitest-environment jsdom
/** Each new card and question starts at the top of the page: a question's time runs from its first moment (R22). */
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds } from '../../support/study-services';

afterEach(() => {
  cleanup();
  document.documentElement.scrollTop = 0;
});

const scrolled = (): number => document.documentElement.scrollTop;
const scrollDown = (): void => {
  document.documentElement.scrollTop = 500;
};

/** Answers the question on screen and goes on: by Continue, or by itself after a right answer. */
async function answer(): Promise<void> {
  const options = screen.getByRole('list', { name: 'Options' });
  fireEvent.click(within(options).getAllByRole('button')[0] as HTMLButtonElement);
  const next = screen.queryByRole('button', { name: 'Continue' });
  if (next) fireEvent.click(next);
  await Promise.resolve();
}

describe('session scroll position', () => {
  it('R22: the next question and the result start at the top of the page, not where the last answer was tapped', async () => {
    const log = new EventLog();
    log.learn(
      'kana',
      KANA_ITEMS.slice(0, 2).map((k) => k.id),
    );
    scrollDown(); // where the Home page was left
    renderApp({ path: '/quiz/kana', progress: createMemoryProgressRepository(counterIds(), { events: log.events }) });
    await screen.findByText('Question 1 of 2');
    expect(scrolled()).toBe(0);
    scrollDown();
    await answer();
    await screen.findByText('Question 2 of 2', undefined, { timeout: 3000 });
    expect(scrolled()).toBe(0);
    scrollDown();
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    await screen.findByRole('heading', { level: 1, name: 'Quiz finished' });
    expect(scrolled()).toBe(0);
  });

  it('R48: each Learn card and the first check start at the top of the page', async () => {
    renderApp({ path: '/learn/kana', progress: createMemoryProgressRepository(counterIds()) });
    await screen.findByText('Card 1 of 5');
    for (let card = 2; card <= 5; card++) {
      scrollDown();
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));
      await screen.findByText(`Card ${String(card)} of 5`);
      expect(scrolled()).toBe(0);
    }
    scrollDown();
    fireEvent.click(screen.getByRole('button', { name: 'Start the checks' }));
    await screen.findByText(/^Check 1 of/);
    expect(scrolled()).toBe(0);
  });
});
