/** Self-tests of the e2e harness: the console-error guard must see every context a test opens (ADR-003). */
import { expect, test } from './fixtures';

test.describe('e2e harness', () => {
  test('US-1.1.4: a console error in the default context fails the test', async ({ page, app }) => {
    test.fail(true, 'the consoleErrors fixture must fail this test at teardown');
    await page.goto(app.appUrl);
    await page.evaluate(() => console.error('synthetic harness error'));
  });

  test('US-1.1.4: a console error in a context opened with newContext fails the test', async ({ app, newContext }) => {
    test.fail(true, 'the consoleErrors fixture must fail this test at teardown');
    const context = await newContext();
    const page = await context.newPage();
    await page.goto(app.appUrl);
    await page.evaluate(() => console.error('synthetic harness error'));
  });

  test("US-1.1.4: a context opened with newContext keeps the project's window size", async ({
    app,
    newContext,
  }, testInfo) => {
    const context = await newContext();
    const page = await context.newPage();
    await page.goto(app.appUrl);
    const size = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
    if (testInfo.project.name === 'pixel7') {
      expect(page.viewportSize()?.width).toBe(412);
      expect(size.width).toBe(412);
    } else {
      expect(page.viewportSize()).toEqual({ width: 1280, height: 800 });
      expect(size).toEqual({ width: 1280, height: 800 });
    }
  });
});
