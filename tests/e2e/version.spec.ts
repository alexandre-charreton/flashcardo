import { readBuilds } from './builds';
import { expect, test } from './fixtures';

const LABEL_FORMAT = /^v\d+\.\d+\.\d+ · \d{4}-\d{2}-\d{2} \d{2}:\d{2} UTC · [0-9a-z]{7}$/;

test.describe('version label', () => {
  test('US-1.5.1: the home page shows the label of the deployed build', async ({ page, app }) => {
    const { a } = readBuilds();
    expect(a.label).toMatch(LABEL_FORMAT);
    await page.goto(app.appUrl);
    await expect(page.getByTestId('version-label')).toHaveText(a.label);
  });

  test('US-1.5.2: two deployments show different version labels', async ({ page, app, browser }) => {
    const { a, b } = readBuilds();
    expect(b.label).toMatch(LABEL_FORMAT);
    expect(b.label).not.toBe(a.label);
    await page.goto(app.appUrl);
    await expect(page.getByTestId('version-label')).toHaveText(a.label);

    app.deploy('b');
    // No service worker exists yet; a new browser context loads the new deployment. T-1-07 covers the update path.
    const context = await browser.newContext();
    try {
      const pageB = await context.newPage();
      await pageB.goto(app.appUrl);
      await expect(pageB.getByTestId('version-label')).toHaveText(b.label);
    } finally {
      await context.close();
    }
  });

  test('US-1.5.1: version.json describes the deployed build', async ({ page, app }) => {
    const { a } = readBuilds();
    const response = await page.request.get(`${app.appUrl}version.json`);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/json');
    expect(await response.json()).toEqual({ version: a.version, builtAt: a.builtAt, commit: a.commit, label: a.label });
  });
});
