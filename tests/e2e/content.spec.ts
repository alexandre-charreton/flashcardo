/** Phase 2 content flow in the built app (T-2-13): import → browse → reload → offline. Synthetic pack only (R24). */
import { writeFileSync } from 'node:fs';
import type { Page, TestInfo } from '@playwright/test';
import { makeSyntheticPack } from '../support/make-pack';
import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow, goOffline, waitForActiveServiceWorker } from './helpers';
import type { PagesServer } from './server';

const HOME_COUNTS = 'Content pack: 3 kanji, 6 Lessons items · built 2026-12-19';

/** Writes `text` under test-results/ (git-ignored; the name avoids the content-pack*.json pattern). */
function writeFile(testInfo: TestInfo, name: string, text: string): string {
  const path = testInfo.outputPath(name);
  writeFileSync(path, text);
  return path;
}

async function importSyntheticPack(page: Page, app: PagesServer, testInfo: TestInfo): Promise<void> {
  const file = writeFile(testInfo, 'synthetic-pack.json', JSON.stringify(makeSyntheticPack()));
  await page.goto(`${app.appUrl}#/import`);
  await page.getByLabel('Content pack file').setInputFiles(file);
  await expect(page.getByText('Lessons items: 6 (4 words, 2 expressions)')).toBeVisible();
  await page.getByRole('button', { name: 'Import' }).click();
  await expect(page.getByRole('status')).toHaveText('Content pack imported.');
}

const items = (page: Page) => page.getByRole('list', { name: 'Items' }).getByRole('link');

test.describe('content flow', () => {
  test('R24: a content pack chosen on the device is imported and the home page shows its counts', async ({
    page,
    app,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await page.getByRole('main').getByRole('link', { name: 'Home' }).click();
    await expect(page.getByText(HOME_COUNTS)).toBeVisible();
  });

  test('R25, R26, R28: every category can be browsed after the import', async ({ page, app }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    const tabs = page.getByRole('navigation', { name: 'Categories' });

    await page.goto(`${app.appUrl}#/browse/kana`);
    await expect(page.getByText('104 items')).toBeVisible();
    const basic = page.getByRole('table', { name: 'Hiragana, basic' });
    await expect(basic.getByRole('link')).toHaveCount(46);
    await expect(page.getByRole('main').getByRole('table').getByRole('link')).toHaveCount(104);
    await expectNoHorizontalOverflow(page, 'main a, main p, h1, main table');
    await page.getByRole('navigation', { name: 'Script' }).getByRole('link', { name: 'Katakana' }).click();
    await expect(page.getByText('124 items')).toBeVisible();
    await expect(page.getByRole('main').getByRole('table').getByRole('link')).toHaveCount(124);
    await expectNoHorizontalOverflow(page, 'main a, main p, h1, main table');
    await page.getByRole('navigation', { name: 'Script' }).getByRole('link', { name: 'Hiragana' }).click();
    await basic.getByRole('link').first().click();
    await expect(page.getByText('Hiragana')).toBeVisible();

    await page.goto(`${app.appUrl}#/browse/kana`);
    await tabs.getByRole('link', { name: 'Kanjis' }).click();
    await expect(page.getByText('3 items')).toBeVisible();
    await expect(items(page)).toHaveCount(3);
    await items(page).first().click();
    await expect(page.getByText("On'yomi")).toBeVisible();
    await page.getByRole('link', { name: 'Back to the list' }).click();

    await tabs.getByRole('link', { name: 'Lessons' }).click();
    await expect(page.getByText('6 items')).toBeVisible();
    await page.getByLabel('Lesson').selectOption('3');
    await expect(page.getByText('2 items')).toBeVisible();
    await expect(page).toHaveURL(/#\/browse\/lesson\?lesson=3$/);
    await expectNoHorizontalOverflow(page, 'main a, main p, h1');
    await items(page).first().click();
    await expect(page.getByText('Genki vocabulary list')).toBeVisible();
    await page.getByRole('link', { name: 'Back to the list' }).click();
    await expect(page.getByText('2 items')).toBeVisible();

    await tabs.getByRole('link', { name: 'Reading' }).click();
    await expect(page.getByRole('list', { name: 'Readings' }).getByRole('listitem')).toHaveCount(2);
  });

  test('R36, R49: a word detail shows furigana and its example sentence', async ({ page, app }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await page.goto(`${app.appUrl}#/browse/lesson/${encodeURIComponent('lesson:deck:1001')}`);
    await expect(page.getByText('Lovely hills and streams, right?')).toBeVisible();
    const written = page.locator('dt', { hasText: 'Written form' }).locator('xpath=following-sibling::dd[1]');
    await expect(written.locator('rt')).toHaveText(['やま', 'かわ']);
    const example = page.locator('dt', { hasText: 'Example' }).locator('xpath=following-sibling::dd[1]');
    await expect(example.locator('strong rt')).toHaveText('やまかわ');
    await expectNoHorizontalOverflow(page, 'main dd, main dt, h1');
  });

  test('R24: the imported pack is still there after a reload', async ({ page, app }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await page.goto(app.appUrl);
    await expect(page.getByText(HOME_COUNTS)).toBeVisible();
    await page.reload();
    await expect(page.getByText(HOME_COUNTS)).toBeVisible();
  });

  test("R24: after an import the app starts offline and still lists the pack's items", async ({
    page,
    app,
    context,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await waitForActiveServiceWorker(page);
    await goOffline(context, app);
    const offlinePage = await context.newPage();
    await offlinePage.goto(`${app.appUrl}#/browse/kanji`);
    await expect(offlinePage.getByText('3 items')).toBeVisible();
    await expect(items(offlinePage)).toHaveCount(3);
    await offlinePage.goto(app.appUrl);
    await expect(offlinePage.getByText(HOME_COUNTS)).toBeVisible();
  });

  test('R24: a file that is not a content pack is rejected and the stored pack is unchanged', async ({
    page,
    app,
  }, testInfo) => {
    await importSyntheticPack(page, app, testInfo);
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Import' }).click();
    await page.getByLabel('Content pack file').setInputFiles(writeFile(testInfo, 'notes.json', '{"hello": "world"}'));
    await expect(page.getByRole('alert')).toContainText('This file is not a Flashcardo content pack.');
    await expect(page.getByRole('button', { name: 'Import' })).toHaveCount(0);
    await page.goto(app.appUrl);
    await expect(page.getByText(HOME_COUNTS)).toBeVisible();
  });
});
