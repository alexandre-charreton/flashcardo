/** Reusable e2e helpers (ADR-003). */
import { expect, type BrowserContext, type Page } from '@playwright/test';
import type { PagesServer } from './server';

/**
 * Counts main-frame document loads of `page` from now on (each one sends a navigation request, also when the service
 * worker answers it). Not `framenavigated`: that also fires for same-document history changes, such as the router's
 * startup `history.replaceState`, which are not reloads.
 */
export function trackNavigations(page: Page): { readonly count: () => number } {
  let navigations = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations += 1;
  });
  return { count: () => navigations };
}

/** Simulates the app going to the background and back to the foreground. */
export async function bringToForeground(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const state of ['hidden', 'visible'] as const) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
}

/** Airplane mode: server refuses connections and the browser context is offline. */
export async function goOffline(context: BrowserContext, app: PagesServer): Promise<void> {
  app.setNetwork('down');
  await context.setOffline(true);
}

export async function goOnline(context: BrowserContext, app: PagesServer): Promise<void> {
  await context.setOffline(false);
  app.setNetwork('up');
}

/** Resolves when a service worker is active for the page's scope (used from T-1-06 on). */
export async function waitForActiveServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    while (registration.active?.state !== 'activated') {
      await new Promise((resolveWait) => setTimeout(resolveWait, 50));
    }
  });
}

/** No horizontal overflow and every element matching `selector` lies inside the viewport width. */
export async function expectNoHorizontalOverflow(page: Page, selector: string): Promise<void> {
  const layout = await page.evaluate((sel) => {
    const innerWidth = window.innerWidth;
    const outside = [...document.querySelectorAll(sel)]
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .filter(({ rect }) => !(rect.left >= 0 && rect.right <= innerWidth))
      .map(({ element, rect }) => `${element.tagName.toLowerCase()} [${rect.left}, ${rect.right}]`);
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth,
      matched: document.querySelectorAll(sel).length,
      outside,
    };
  }, selector);
  expect(layout.matched, `elements matching ${selector}`).toBeGreaterThan(0);
  expect(layout.scrollWidth, 'document scroll width').toBeLessThanOrEqual(layout.innerWidth);
  expect(layout.outside, 'elements outside the viewport width').toEqual([]);
}
