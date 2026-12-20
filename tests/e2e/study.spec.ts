/** Phase 4 study flows in the built app (T-4-08), on the phone and desktop projects. No real waits (page.clock). */
import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow } from './helpers';
import { answerKana, learnKanas, pauseClock } from './study-helpers';

test.describe('study flows', () => {
  test.beforeEach(async ({ page }) => {
    await pauseClock(page);
  });

  test('R1, R51: the home page shows four tiles that fit the screen', async ({ page, app }) => {
    await page.goto(app.appUrl);
    const tiles = page.getByRole('list', { name: 'Categories' }).getByRole('article');
    await expect(tiles).toHaveCount(4);
    await expect(tiles.getByRole('heading', { level: 2 })).toHaveText(['Kanas', 'Kanjis', 'Lessons', 'Reading']);
    await expectNoHorizontalOverflow(page, 'main article, main a, main button');
  });

  test('R10, R48: a Kanas Learning session runs from the cards through the checks to the result', async ({
    page,
    app,
  }) => {
    await page.goto(app.appUrl);
    await page.getByRole('link', { name: 'Learn Kanas' }).click();
    await expect(page.getByTestId('card-glyph')).toHaveText('あ');
    await learnKanas(page, app.appUrl);
    await expect(page.getByRole('list', { name: 'Learned items' }).getByRole('listitem')).toHaveCount(5);
    await expectNoHorizontalOverflow(page, 'main li, main a, main button');
  });

  test('R2, R3: after Learning, the Kanas tile shows its last activity as just now', async ({ page, app }) => {
    await learnKanas(page, app.appUrl);
    await page.getByRole('main').getByRole('link', { name: 'Home' }).click();
    const kanas = page.getByRole('article', { name: 'Kanas' });
    await expect(kanas.getByText('0 / 228 known')).toBeVisible();
    await expect(kanas.getByText('Last activity: just now')).toBeVisible();
    await expect(page.getByRole('article', { name: 'Kanjis' }).getByText('Last activity: Never')).toBeVisible();
  });

  test('R11, R22, R47: a Revision question times out on a fake clock: the bar turns red, the answer is highlighted, Continue goes on', async ({
    page,
    app,
  }) => {
    await learnKanas(page, app.appUrl);
    await page.goto(`${app.appUrl}#/revise/kana`);
    await expect(page.getByText('Question 1 of 5')).toBeVisible();
    const timer = page.getByRole('timer', { name: 'Time left' });
    await expect(timer).toHaveAttribute('data-colour', 'green');
    await expect(timer).toHaveText('12 s');
    // Mid-second samples: the bar repaints on animation frames, so a sample on a whole second can see the frame before it.
    await page.clock.runFor(10_500);
    await expect(timer).toHaveAttribute('data-colour', 'red');
    await expect(timer).toHaveText('2 s');
    await page.clock.runFor(1_500);
    await expect(page.getByRole('status')).toHaveText('Time is up: the answer is highlighted.');
    await expect(page.locator('[data-result="answer"]')).toHaveCount(1);
    await page.clock.runFor(30_000);
    await expect(page.getByText('Question 1 of 5')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Question 2 of 5')).toBeVisible();
  });

  test('R12, R14, R15: Quiz answers change the scores on the result screen', async ({ page, app }) => {
    await learnKanas(page, app.appUrl);
    await page.goto(`${app.appUrl}#/quiz/kana`);
    await expect(page.getByText('Question 1 of 5')).toBeVisible();
    await answerKana(page, 'right');
    await page.clock.runFor(1200);
    await expect(page.getByText('Question 2 of 5')).toBeVisible();
    await answerKana(page, 'wrong');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Question 3 of 5')).toBeVisible();
    await page.clock.runFor(12_000);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Question 4 of 5')).toBeVisible();
    await page.getByRole('button', { name: 'End session' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Quiz finished' })).toBeVisible();
    await expect(page.getByText('1 of 3 correct')).toBeVisible();
    const answers = page.getByRole('list', { name: 'Answers' }).getByRole('listitem');
    await expect(answers).toHaveCount(3);
    await expect(answers.nth(0)).toContainText('Score 0 → 1');
    await expect(answers.nth(1)).toContainText('Wrong');
    await expect(answers.nth(1)).toContainText('Score 0 → 0');
    await expect(answers.nth(2)).toContainText('Time out');
  });

  test('R46: a Learning size saved in Settings is used, and kept after a reload', async ({ page, app }) => {
    await page.goto(`${app.appUrl}#/settings`);
    await page.getByLabel('New items per Learning session').fill('3');
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status')).toHaveText('Settings saved.');
    await page.reload();
    await expect(page.getByLabel('New items per Learning session')).toHaveValue('3');
    await page.goto(`${app.appUrl}#/learn/kana`);
    await expect(page.getByText('Card 1 of 3')).toBeVisible();
  });

  test('Phase 4: the dark theme chosen in Settings is applied and kept after a reload', async ({ page, app }) => {
    await page.goto(`${app.appUrl}#/settings`);
    await page.getByRole('radiogroup', { name: 'Theme' }).getByLabel('Dark').check();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await background()).toBe('rgb(20, 26, 38)');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radiogroup', { name: 'Theme' }).getByLabel('Dark')).toBeChecked();
    expect(await background()).toBe('rgb(20, 26, 38)');
  });
});
