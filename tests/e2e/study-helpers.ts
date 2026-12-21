/** Phase 4 study flows in the built app (T-4-08): kana answers from the R25 table, on Playwright's paused clock. */
import { writeFileSync } from 'node:fs';
import { expect, type Page, type TestInfo } from '@playwright/test';
import type { ContentPack } from '../../src/content/schema';
import type { ProgressEvent } from '../../src/domain/events';
import { correctKanaOption } from '../support/kana-answers';
import { makeSyntheticPack } from '../support/make-pack';
import type { PagesServer } from './server';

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

/** Writes `text` under test-results/ (git-ignored; the name avoids the content-pack*.json pattern). */
export function writeFile(testInfo: TestInfo, name: string, text: string): string {
  const path = testInfo.outputPath(name);
  writeFileSync(path, text);
  return path;
}

/** `pack`: the synthetic pack, or a variant with the same items. */
export async function importSyntheticPack(
  page: Page,
  app: PagesServer,
  testInfo: TestInfo,
  pack: ContentPack = makeSyntheticPack(),
): Promise<void> {
  const file = writeFile(testInfo, 'synthetic-pack.json', JSON.stringify(pack));
  await page.goto(`${app.appUrl}#/import`);
  await page.getByLabel('Content pack file').setInputFiles(file);
  await expect(page.getByText('Lessons items: 8 (4 words, 2 expressions, 2 grammar exercises)')).toBeVisible();
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByRole('status')).toHaveText('Content pack imported.');
}

/** Events of one finished Learning session per category, a day before `E2E_NOW`: these items are learned at score 0. */
export function learnedEvents(
  learned: Partial<Readonly<Record<'kana' | 'kanji' | 'lesson', readonly string[]>>>,
): ProgressEvent[] {
  return Object.entries(learned).flatMap(([category, itemIds]): ProgressEvent[] => {
    const base = { device: 'seed', ts: E2E_NOW.getTime() - 86_400_000, sessionId: `seed-${category}` } as const;
    return [
      { ...base, id: `seed-${category}-1`, kind: 'sessionStarted', category: category as 'kana', mode: 'learn' },
      { ...base, id: `seed-${category}-2`, kind: 'learned', itemIds },
    ];
  });
}

/** Stores events straight in the app's IndexedDB log, for progress that would take many sessions to reach in the UI
 *  (the 228 kana before a reading unlocks). The page re-reads the log when it loads again. */
export async function seedEvents(page: Page, events: readonly ProgressEvent[]): Promise<void> {
  await page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('flashcardo');
        open.onerror = () => {
          reject(open.error ?? new Error('could not open the database'));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('events', 'readwrite');
          for (const event of list) tx.objectStore('events').put(event);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error('could not store the events'));
          };
        };
      }),
    [...events],
  );
}
