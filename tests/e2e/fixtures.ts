/** Playwright fixtures (ADR-003): `app` = a per-test Pages-like server, `consoleErrors` = fails a test on console errors. */
import { test as base, expect } from '@playwright/test';
import { startPagesServer, type PagesServer } from './server';

export const test = base.extend<{ app: PagesServer; consoleErrors: string[] }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixture dependencies.
  app: async ({}, use) => {
    const server = await startPagesServer({ a: 'dist-e2e/a', b: 'dist-e2e/b' }, 'a');
    await use(server);
    await server.close();
  },
  consoleErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      context.on('weberror', (webError) => errors.push(String(webError.error())));
      await use(errors);
      expect(errors, 'console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
