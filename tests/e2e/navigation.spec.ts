import { expect, test } from './fixtures';
import { expectNoHorizontalOverflow } from './helpers';

test.describe('navigation', () => {
  test('R24: the published app shows the content status on the home page with no pack', async ({ page, app }) => {
    await page.goto(app.appUrl);
    const content = page.getByRole('region', { name: 'Content' });
    await expect(content.getByRole('heading', { level: 2, name: 'Content' })).toBeVisible();
    await expect(content.getByText('No content pack imported yet.')).toBeVisible();
    await expect(content.getByRole('link', { name: 'Import content pack' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'nav a, h1, h2, p, main a');
  });

  test('R24: a hash address that does not exist shows "Page not found" and the link leads home', async ({
    page,
    app,
  }) => {
    await page.goto(`${app.appUrl}#/no/such/page`);
    await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to the home page' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    expect(new URL(page.url()).hash).toBe('#/');
  });
});
