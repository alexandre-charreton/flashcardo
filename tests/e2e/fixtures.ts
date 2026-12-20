/**
 * Playwright fixtures (ADR-003):
 * - `app`: a per-test Pages-like server;
 * - `consoleErrors` (auto): fails a test on console errors or uncaught page errors in any context it watches;
 * - `newContext`: opens another browser context with the project's window settings, watched by `consoleErrors`;
 * - `warmUp` (auto, per worker): one page load through the worker's new browser before its first test (ADR-003);
 * - every context, the default one and those from `newContext`, gets `noGoogle`.
 */
import { test as base, expect, type BrowserContext, type BrowserContextOptions } from '@playwright/test';
import { startPagesServer, type PagesServer } from './server';

/** Pushes console errors and uncaught page errors of every page of `context` into `errors`. */
function watch(context: BrowserContext, errors: string[]): void {
  context.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  context.on('weberror', (webError) => errors.push(String(webError.error())));
}

const GIS_CLIENT = 'https://accounts.google.com/gsi/client';

/**
 * No test reaches Google (ADR-017 §6). Google's script is an empty stand-in, so the app's preload fails quietly, and
 * any other Google request is aborted, which the console-error check reports. `fakeGoogle` (tests/e2e/fake-google.ts)
 * registers its routes later, so they take precedence.
 */
async function noGoogle(context: BrowserContext): Promise<void> {
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(google\.com|googleapis\.com)\//, (route) =>
    route.request().url() === GIS_CLIENT
      ? route.fulfill({ status: 200, contentType: 'text/javascript', body: '' })
      : route.abort(),
  );
}

/** A warm-up slower than this is reported, so the loopback stall stays visible (ADR-003). */
const SLOW_WARM_UP_MS = 5_000;

export const test = base.extend<
  {
    app: PagesServer;
    consoleErrors: string[];
    newContext: (options?: BrowserContextOptions) => Promise<BrowserContext>;
  },
  { warmUp: void }
>({
  // ADR-003: on the dev PC the first loopback connections of a newly launched Chromium stall for 10–20 s and sometimes
  // reset, so the first test of each worker failed now and then (T-3-03, T-5-06, T-5-07). This load takes the stall
  // instead, outside any test and its console-error watch. Later loads are fast; CI is not affected.
  warmUp: [
    async ({ browser }, use) => {
      const server = await startPagesServer({ a: 'dist-e2e/a', b: 'dist-e2e/b' }, 'a');
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const started = Date.now();
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          await page.goto(server.appUrl, { timeout: 30_000 });
          break;
        } catch {
          // The stall or reset this warm-up exists to absorb; the next attempt usually succeeds.
        }
      }
      const elapsed = Date.now() - started;
      if (elapsed > SLOW_WARM_UP_MS) process.stderr.write(`e2e warm-up: first page load took ${String(elapsed)} ms\n`);
      await context.close();
      await server.close();
      await use();
    },
    { scope: 'worker', auto: true, timeout: 120_000 },
  ],
  context: async ({ context }, use) => {
    await noGoogle(context);
    await use(context);
  },
  // eslint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixture dependencies.
  app: async ({}, use) => {
    const server = await startPagesServer({ a: 'dist-e2e/a', b: 'dist-e2e/b' }, 'a');
    await use(server);
    await server.close();
  },
  consoleErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      watch(context, errors);
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
  // Depends on consoleErrors, so its teardown (closing the contexts) runs before the console-error assertion.
  newContext: async (
    { browser, consoleErrors, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, contextOptions },
    use,
  ) => {
    const created: BrowserContext[] = [];
    await use(async (options?: BrowserContextOptions) => {
      const context = await browser.newContext({
        viewport,
        userAgent,
        deviceScaleFactor,
        isMobile,
        hasTouch,
        ...contextOptions,
        ...options,
      });
      watch(context, consoleErrors);
      await noGoogle(context);
      created.push(context);
      return context;
    });
    for (const context of created) await context.close();
  },
});

export { expect };
