import type { Page } from '@playwright/test';
import { readBuilds } from './builds';
import { expect, test } from './fixtures';
import {
  bringToForeground,
  expectNoHorizontalOverflow,
  goOffline,
  goOnline,
  trackNavigations,
  waitForActiveServiceWorker,
} from './helpers';
import type { PagesServer } from './server';

const BANNER_TIMEOUT = 60_000; // US-1.4.2: "within 1 minute"

const banner = (page: Page) => page.getByRole('status').filter({ hasText: 'Update available' });
const updateButton = (page: Page) => page.getByRole('button', { name: 'Update', exact: true });
const laterButton = (page: Page) => page.getByRole('button', { name: 'Later', exact: true });
const label = (page: Page) => page.getByTestId('version-label');
const swRequests = (app: PagesServer) => app.requests.filter((served) => served.path === '/flashcardo/sw.js').length;

/**
 * Opens build A like a returning user: the first visit installs the service worker, and the reload makes the page
 * controlled by it (the worker does not claim the first page, ADR-005).
 */
async function openBuildA(page: Page, app: PagesServer): Promise<void> {
  await page.goto(app.appUrl);
  await waitForActiveServiceWorker(page);
  await page.reload();
  await expect(label(page)).toHaveText(readBuilds().a.label);
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
}

test.describe('update flow', () => {
  test.beforeEach(() => {
    test.setTimeout(120_000);
  });

  test('US-1.4.2: opening the app online after a new deployment shows Update available within 1 minute', async ({
    page,
    app,
    context,
  }) => {
    await openBuildA(page, app);
    await page.close();
    app.deploy('b');
    const reopened = await context.newPage();
    await reopened.goto(app.appUrl);
    await expect(banner(reopened)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await expect(label(reopened)).toHaveText(readBuilds().a.label);
  });

  test('US-1.4.2: returning to the foreground after a new deployment shows Update available within 1 minute', async ({
    page,
    app,
  }) => {
    await openBuildA(page, app);
    const navigations = trackNavigations(page);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await expect(label(page)).toHaveText(readBuilds().a.label);
    expect(navigations.count()).toBe(0);
  });

  test('US-1.4.2: the network coming back after a new deployment shows Update available', async ({
    page,
    app,
    context,
  }) => {
    await openBuildA(page, app);
    await goOffline(context, app);
    app.deploy('b');
    await goOnline(context, app);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await expect(label(page)).toHaveText(readBuilds().a.label);
  });

  test('US-1.4.3: tapping Update reloads once and shows the new version label within 10 seconds', async ({
    page,
    app,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    const navigations = trackNavigations(page);
    await updateButton(page).click();
    await expect(label(page)).toHaveText(readBuilds().b.label, { timeout: 10_000 });
    await expect(banner(page)).toBeHidden();
    expect(navigations.count()).toBe(1);
  });

  test('US-1.4.4: tapping Later closes the banner and keeps the old version', async ({ page, app }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    const navigations = trackNavigations(page);
    await laterButton(page).click();
    await expect(banner(page)).toBeHidden();
    await expect(label(page)).toHaveText(readBuilds().a.label);
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    expect(navigations.count()).toBe(0);
  });

  test('US-1.4.4: after Later, returning to the foreground does not show the banner again in the same session', async ({
    page,
    app,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await laterButton(page).click();
    await expect(banner(page)).toBeHidden();
    const navigations = trackNavigations(page);
    const before = swRequests(app);
    await bringToForeground(page);
    await expect.poll(() => swRequests(app), { timeout: 30_000 }).toBeGreaterThan(before);
    // Asserting that nothing happens after the check: no banner comes back.
    await page.waitForTimeout(2_000);
    await expect(banner(page)).toBeHidden();
    await expect(label(page)).toHaveText(readBuilds().a.label);
    expect(navigations.count()).toBe(0);
  });

  test('US-1.4.4: after Later, the next app open shows the banner again or runs the new version', async ({
    page,
    app,
    context,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await laterButton(page).click();
    await expect(banner(page)).toBeHidden();
    await page.close();
    const reopened = await context.newPage();
    await reopened.goto(app.appUrl);
    await expect(banner(reopened).or(reopened.getByText(readBuilds().b.label))).toBeVisible({
      timeout: BANNER_TIMEOUT,
    });
  });

  test('US-1.4.5: the app never reloads or changes version on its own', async ({ page, app }) => {
    await openBuildA(page, app);
    const navigations = trackNavigations(page);
    app.deploy('b');
    await bringToForeground(page);
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    // Asserting that nothing happens: no reload and no version change while the banner waits.
    await page.waitForTimeout(3_000);
    expect(navigations.count()).toBe(0);
    await expect(label(page)).toHaveText(readBuilds().a.label);
    const waiting = await page.evaluate(async () => (await navigator.serviceWorker.ready).waiting !== null);
    expect(waiting).toBe(true);
  });

  test('US-1.4.6: with no newer version deployed, no banner appears', async ({ page, app }) => {
    await openBuildA(page, app);
    const before = swRequests(app);
    await bringToForeground(page);
    await expect.poll(() => swRequests(app), { timeout: 30_000 }).toBeGreaterThan(before);
    // Asserting that nothing happens after the check: no banner.
    await page.waitForTimeout(2_000);
    await expect(banner(page)).toBeHidden();
    await expect(label(page)).toHaveText(readBuilds().a.label);
  });

  test('US-1.4.7: offline, the app runs the last version it loaded and shows no banner and no error', async ({
    page,
    app,
    context,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await goOffline(context, app);
    const offlinePage = await context.newPage();
    await offlinePage.goto(app.appUrl);
    await expect(label(offlinePage)).toHaveText(readBuilds().a.label);
    await bringToForeground(offlinePage);
    // Asserting that nothing happens while offline: no banner, no error.
    await offlinePage.waitForTimeout(2_000);
    await expect(banner(offlinePage)).toBeHidden();
    await expect(offlinePage.locator('body')).not.toContainText(/error|no internet|offline/i);
    // Console errors and uncaught page errors are asserted by the auto fixture `consoleErrors` at teardown.
  });

  test('US-1.3.2: offline after an update, the app shows the newer label it loaded online', async ({
    page,
    app,
    context,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await updateButton(page).click();
    await expect(label(page)).toHaveText(readBuilds().b.label, { timeout: 10_000 });
    await goOffline(context, app);
    const offlinePage = await context.newPage();
    await offlinePage.goto(app.appUrl);
    await expect(label(offlinePage)).toHaveText(readBuilds().b.label);
  });

  test('US-1.1.3: with the update banner visible, all text and both buttons stay visible without horizontal scrolling', async ({
    page,
    app,
  }) => {
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await expectNoHorizontalOverflow(page, 'h1, p, button');
    const bannerBox = await banner(page).boundingBox();
    expect(bannerBox).not.toBeNull();
    for (const other of [page.locator('h1'), label(page)]) {
      const box = await other.boundingBox();
      expect(box).not.toBeNull();
      if (bannerBox === null || box === null) continue;
      const overlaps =
        box.x < bannerBox.x + bannerBox.width &&
        bannerBox.x < box.x + box.width &&
        box.y < bannerBox.y + bannerBox.height &&
        bannerBox.y < box.y + box.height;
      expect(overlaps, 'banner overlaps the title or the version label').toBe(false);
    }
    for (const button of [updateButton(page), laterButton(page)]) {
      await expect(button).toBeVisible();
      const box = await button.boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test('US-1.4.3: on the very first page of a device, Update shows the new version', async ({ page, app }) => {
    // No extra reload here: this page is the one that installed the service worker.
    await page.goto(app.appUrl);
    await waitForActiveServiceWorker(page);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    const navigations = trackNavigations(page);
    await updateButton(page).click();
    await expect(label(page)).toHaveText(readBuilds().b.label, { timeout: 10_000 });
    await expect(banner(page)).toBeHidden();
    expect(navigations.count()).toBe(1);
  });

  test('US-1.4.3: after a hard reload, Update shows the new version', async ({ page, app, context }) => {
    await openBuildA(page, app);
    // A second window of the app stays open and controlled. Without it, the old worker would have no client after the
    // hard reload, the new version would activate at once without waiting, and there would be no banner to tap.
    const otherWindow = await context.newPage();
    await otherWindow.goto(app.appUrl);
    await expect(label(otherWindow)).toHaveText(readBuilds().a.label);
    // A hard reload bypasses the service worker, so the page is not controlled.
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBypassServiceWorker', { bypass: true });
    await page.reload();
    await cdp.send('Network.setBypassServiceWorker', { bypass: false });
    expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
    await expect(label(page)).toHaveText(readBuilds().a.label);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    const navigations = trackNavigations(page);
    await updateButton(page).click();
    await expect(label(page)).toHaveText(readBuilds().b.label, { timeout: 10_000 });
    expect(navigations.count()).toBe(1);
  });

  test('US-1.4.5: the first visit does not reload the page when the service worker takes control', async ({
    page,
    app,
  }) => {
    const navigations = trackNavigations(page);
    await page.goto(app.appUrl);
    await waitForActiveServiceWorker(page);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    // Asserting that nothing happens after the worker takes control: no reload.
    await page.waitForTimeout(2_000);
    expect(navigations.count()).toBe(1);
    await expect(label(page)).toHaveText(readBuilds().a.label);
  });

  test('US-1.4.2: banner screenshot for the review (only with SCREENSHOTS=1)', async ({ page, app }, testInfo) => {
    test.skip(process.env.SCREENSHOTS !== '1', 'screenshots are taken only on request');
    await openBuildA(page, app);
    app.deploy('b');
    await bringToForeground(page);
    await expect(banner(page)).toBeVisible({ timeout: BANNER_TIMEOUT });
    await page.screenshot({ path: `tests/e2e/__screenshots__/T-1-07/banner-${testInfo.project.name}.png` });
  });
});
