/** Phase 4 study flows in the built app (T-4-08): kana answers from the R25 table, on Playwright's paused clock. */
import { expect, type Page } from '@playwright/test';
import { correctKanaOption } from '../support/kana-answers';

export const E2E_NOW = new Date('2026-12-20T09:00:00.000Z');

/** Fake time, paused: timers and frames move only with runFor (no real waits, ADR-015 §4). */
export async function pauseClock(page: Page): Promise<void> {
  await page.clock.install({ time: E2E_NOW });
  await page.clock.pauseAt(new Date(E2E_NOW.getTime() + 1000));
}

/** Answers the kana question on screen: the right option, or the one after it. */
export async function answerKana(page: Page, how: 'right' | 'wrong'): Promise<void> {
  const region = page.getByRole('region', { name: 'Question' });
  await expect(region).toBeVisible();
  const format = (await region.getAttribute('data-format')) ?? '';
  const prompt = (await region.getByTestId('prompt').textContent()) ?? '';
  const buttons = region.getByRole('list', { name: 'Options' }).getByRole('button');
  const texts = await buttons.allTextContents();
  const right = correctKanaOption(format, prompt, texts);
  expect(right, `right option of ${format} "${prompt}" in ${texts.join(', ')}`).toBeGreaterThanOrEqual(0);
  await buttons.nth(how === 'right' ? right : (right + 1) % texts.length).click();
}

/** A whole Kanas Learning session of `size` items, every check answered right. */
export async function learnKanas(page: Page, appUrl: string, size = 5): Promise<void> {
  await page.goto(`${appUrl}#/learn/kana`);
  for (let card = 1; card < size; card++) {
    await expect(page.getByText(`Card ${card} of ${size}`)).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();
  }
  await page.getByRole('button', { name: 'Start the checks' }).click();
  for (let check = 1; check <= size; check++) {
    await expect(page.getByText(`Check ${check} of ${size}`)).toBeVisible();
    await answerKana(page, 'right');
    await page.clock.runFor(1200);
  }
  await expect(page.getByText(`You learned ${size} new items.`)).toBeVisible();
}
