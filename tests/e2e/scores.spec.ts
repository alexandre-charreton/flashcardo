/** The Scores page in the built app (R53, ADR-022), on the phone and desktop projects. Synthetic pack only (R24). */
import { isGrammar } from '../../src/domain/items';
import { makeSyntheticPack } from '../support/make-pack';
import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow } from './helpers';
import { importSyntheticPack, pauseClock } from './study-helpers';

test.describe('scores set by hand', () => {
  test('R53: scores set by hand show on Home, open a quiz, and can be taken back', async ({ page, app }, testInfo) => {
    await pauseClock(page);
    await importSyntheticPack(page, app, testInfo);
    await page.goto(`${app.appUrl}#/settings`);
    await page.getByRole('link', { name: 'Change scores by hand' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Scores' })).toBeVisible();

    // The bar with the score stays on screen above the long list of kana.
    await page.getByLabel('Script').selectOption({ label: 'Hiragana' });
    await page.getByRole('button', { name: 'Select all 104 items' }).click();
    await page.getByRole('list', { name: 'Items' }).getByRole('listitem').nth(40).scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: 'Set score' })).toBeInViewport({ ratio: 1 });
    await expectNoHorizontalOverflow(page, 'main li, main a, main button, main select, main input');
    await page.getByLabel('New score').selectOption({ label: '9' });
    await page.getByRole('button', { name: 'Set score' }).click();
    await page.getByRole('button', { name: 'Change 104 items' }).click();
    await expect(page.getByText('104 items set to score 9.')).toBeVisible();

    await page.goto(`${app.appUrl}#/`);
    const tile = page.getByRole('article', { name: 'Kanas' });
    await expect(tile).toContainText('104 / 228 known');
    await expect(tile).toContainText('Never'); // R53.3: no learning or review was done
    await tile.getByRole('link', { name: 'Quiz Kanas' }).click();
    await expect(page.getByRole('region', { name: 'Question' })).toBeVisible();

    await page.goto(`${app.appUrl}#/scores/kana`);
    await page.getByLabel('Search').fill('kya');
    await page.getByRole('checkbox', { name: /きゃ/ }).check();
    await page.getByLabel('New score').selectOption({ label: 'Not learned' });
    await page.getByRole('button', { name: 'Set score' }).click();
    await expect(page.getByText('1 item put back to not learned.')).toBeVisible();
    await page.goto(`${app.appUrl}#/`);
    await expect(tile).toContainText('103 / 228 known');
  });

  test('R53: a long title leaves room for the text beside it', async ({ page, app }, testInfo) => {
    const pack = makeSyntheticPack();
    const title = 'A synthetic grammar point with a very long title that goes on and on for more than one line';
    const lessons = pack.lessons.map((item) => (isGrammar(item) ? { ...item, title } : item));
    await pauseClock(page);
    await importSyntheticPack(page, app, testInfo, makeSyntheticPack({ lessons }));
    await page.goto(`${app.appUrl}#/scores/lesson`);
    const text = page
      .getByRole('listitem')
      .filter({ hasText: title })
      .first()
      .getByText(/^grammar/);
    await expect(text).toBeVisible();
    // Not a column of single letters.
    expect((await text.boundingBox())?.width).toBeGreaterThan(50);
    await expectNoHorizontalOverflow(page, 'main li, main label');
  });
});
