import { readBuilds } from './builds';
import { expect, test } from './fixtures';
import { goOffline, waitForActiveServiceWorker } from './helpers';

test.describe('offline start', () => {
  test.beforeEach(async ({ page, app, context }) => {
    await page.goto(app.appUrl);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await waitForActiveServiceWorker(page);
    await goOffline(context, app);
  });

  test('US-1.3.1: after one online visit the app opens offline from its address', async ({ app, context }) => {
    const offlinePage = await context.newPage();
    await offlinePage.goto(app.appUrl);
    await expect(offlinePage.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    await expect(offlinePage.getByTestId('version-label')).toBeVisible();
  });

  test('US-1.3.1: after one online visit a reload while offline shows the home page', async ({ page }) => {
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    await expect(page.getByTestId('version-label')).toBeVisible();
  });

  test('US-1.1.5: offline, the app starts at /flashcardo/ (the manifest start page)', async ({
    page,
    app,
    context,
  }) => {
    const startUrl = await page.evaluate(async () => {
      const manifest = (await (await fetch('manifest.webmanifest')).json()) as { start_url: string };
      return manifest.start_url;
    });
    const offlinePage = await context.newPage();
    await offlinePage.goto(app.appUrl);
    await expect(offlinePage.getByRole('heading', { level: 1 })).toBeVisible();
    expect(new URL(offlinePage.url()).pathname).toBe('/flashcardo/');
    expect(new URL(offlinePage.url()).pathname).toBe(startUrl);
  });

  test('US-1.3.2: opened offline, the app shows no error and the version label last loaded online', async ({
    app,
    context,
  }) => {
    const { a } = readBuilds();
    app.deploy('b');
    const offlinePage = await context.newPage();
    await offlinePage.goto(app.appUrl);
    await expect(offlinePage.getByTestId('version-label')).toHaveText(a.label);
    await expect(offlinePage.locator('body')).not.toContainText(/error|no internet|offline/i);
    // Console errors and uncaught page errors are asserted by the auto fixture `consoleErrors` at teardown.
  });
});
