import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  // Local runs: at most 2 workers. On the developer PC, many parallel loopback HTTP connections stall for 10 s or more
  // (seen with plain Node clients too, outside Playwright), which made the default worker count time out. CI keeps the
  // default. See the T-1-03 dev report.
  workers: process.env.CI ? undefined : 2,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'pixel7', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
});
