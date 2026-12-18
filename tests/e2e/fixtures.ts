/**
 * Playwright fixtures (ADR-003):
 * - `app`: a per-test Pages-like server;
 * - `consoleErrors` (auto): fails a test on console errors or uncaught page errors in any context it watches;
 * - `newContext`: opens another browser context with the project's window settings, watched by `consoleErrors`.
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

export const test = base.extend<{
  app: PagesServer;
  consoleErrors: string[];
  newContext: (options?: BrowserContextOptions) => Promise<BrowserContext>;
}>({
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
      created.push(context);
      return context;
    });
    for (const context of created) await context.close();
  },
});

export { expect };
