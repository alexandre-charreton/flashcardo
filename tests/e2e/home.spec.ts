import { expectNoHorizontalOverflow } from './helpers';
import { expect, test } from './fixtures';

test.describe('home page', () => {
  test('US-1.1.1: opening the app address shows Hello Flashcardo and the version label', async ({ page, app }) => {
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    const label = page.getByTestId('version-label');
    await expect(label).toBeVisible();
    await expect(label).toHaveText(/^v/);
  });

  test('US-1.1.2: the window title reads Flashcardo', async ({ page, app }) => {
    await page.goto(app.appUrl);
    await expect(page).toHaveTitle('Flashcardo');
  });

  test('US-1.1.3: all text is visible without horizontal scrolling', async ({ page, app }, testInfo) => {
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const viewport = page.viewportSize();
    if (testInfo.project.name === 'pixel7') {
      expect(viewport?.width).toBe(412);
    } else {
      expect(testInfo.project.name).toBe('desktop');
      expect(viewport).toEqual({ width: 1280, height: 800 });
    }
    await expectNoHorizontalOverflow(page, 'h1, p');
  });

  test('US-1.1.3: the page does not need zooming', async ({ page, app }) => {
    await page.goto(app.appUrl);
    const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewportMeta).toContain('width=device-width');
    expect(viewportMeta).toContain('initial-scale=1');
    expect(viewportMeta).not.toContain('user-scalable=no');
    expect(viewportMeta).not.toContain('maximum-scale=1');
    const fontSize = (selector: string) =>
      page.locator(selector).evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(await fontSize('h1')).toBeGreaterThanOrEqual(24);
    expect(await fontSize('[data-testid="version-label"]')).toBeGreaterThanOrEqual(12);
  });

  test('US-1.1.4: the home page shows no error and the console reports none', async ({ page, app }) => {
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('body')).not.toContainText(/error/i);
    // Console errors and uncaught page errors are asserted by the auto fixture `consoleErrors` at teardown.
  });

  test('US-1.1.5: every file the home page loads is served under /flashcardo/', async ({ page, app }) => {
    await page.goto(app.appUrl, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const redirect = await page.request.get(`${app.origin}/flashcardo`, { maxRedirects: 0 });
    expect(redirect.status()).toBe(301);
    expect(redirect.headers()['location']).toBe('/flashcardo/');

    expect(app.requests.length).toBeGreaterThan(1);
    for (const served of app.requests) {
      if (served.path === '/flashcardo') {
        expect(served.status, served.path).toBe(301);
      } else {
        expect(served.path, 'served path').toMatch(/^\/flashcardo\//);
        expect(served.status, served.path).toBeLessThan(400);
      }
    }
    expect(app.requests.filter((served) => served.path === '/flashcardo')).toHaveLength(1);
  });

  test('US-1.1.5: the app is not served at the site root', async ({ page, app }) => {
    const root = await page.request.get(`${app.origin}/`);
    expect(root.status()).toBe(404);
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
  });

  test('US-1.1.3: home page screenshot for the review (only with SCREENSHOTS=1)', async ({ page, app }, testInfo) => {
    test.skip(process.env.SCREENSHOTS !== '1', 'screenshots are taken only on request');
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.screenshot({
      path: `tests/e2e/__screenshots__/T-1-03/home-${testInfo.project.name}.png`,
      fullPage: true,
    });
  });
});
