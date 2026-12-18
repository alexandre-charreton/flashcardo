import { APP_ICONS } from '../../src/app/manifest';
import { expect, test } from './fixtures';
import { waitForActiveServiceWorker } from './helpers';

interface ManifestJson {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngSize(bytes: Buffer): { width: number; height: number } {
  expect([...bytes.subarray(0, 8)], 'PNG signature').toEqual(PNG_SIGNATURE);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test.describe('install', () => {
  test('US-1.2.4: the page links the web app manifest', async ({ page, app }) => {
    await page.goto(app.appUrl);
    const href = await page.locator('link[rel="manifest"]').evaluate((link: HTMLLinkElement) => link.href);
    expect(new URL(href).pathname).toBe('/flashcardo/manifest.webmanifest');
    const response = await page.request.get(href);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('application/manifest+json');
  });

  test('US-1.2.4: the manifest names the app Flashcardo and opens standalone at the home page', async ({
    page,
    app,
  }) => {
    const manifest = (await (await page.request.get(`${app.appUrl}manifest.webmanifest`)).json()) as ManifestJson;
    expect(manifest.name).toBe('Flashcardo');
    expect(manifest.short_name).toBe('Flashcardo');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/flashcardo/');
    expect(manifest.scope).toBe('/flashcardo/');
    expect(manifest.id).toBe('/flashcardo/');
  });

  test('US-1.2.4: every manifest icon is served as a PNG of its declared size', async ({ page, app }) => {
    const manifest = (await (await page.request.get(`${app.appUrl}manifest.webmanifest`)).json()) as ManifestJson;
    expect(manifest.icons).toHaveLength(APP_ICONS.length);
    for (const icon of manifest.icons) {
      const response = await page.request.get(new URL(icon.src, app.appUrl).href);
      expect(response.status(), icon.src).toBe(200);
      expect(response.headers()['content-type'], icon.src).toBe('image/png');
      const [width, height] = icon.sizes.split('x').map(Number);
      expect(pngSize(await response.body()), icon.src).toEqual({ width, height });
    }
    expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ]);
  });

  test('US-1.2.4: a service worker controls the app after the first visit', async ({ page, app }) => {
    await page.goto(app.appUrl);
    await waitForActiveServiceWorker(page);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Hello Flashcardo', exact: true })).toBeVisible();
    const state = await page.evaluate(async () => ({
      controlled: navigator.serviceWorker.controller !== null,
      scope: (await navigator.serviceWorker.ready).scope,
    }));
    expect(state).toEqual({ controlled: true, scope: app.appUrl });
  });

  test('US-1.1.5: the manifest start page, scope and icons are all under /flashcardo/', async ({ page, app }) => {
    const manifest = (await (await page.request.get(`${app.appUrl}manifest.webmanifest`)).json()) as ManifestJson;
    const manifestUrl = `${app.appUrl}manifest.webmanifest`;
    for (const url of [manifest.id, manifest.start_url, manifest.scope, ...manifest.icons.map((icon) => icon.src)]) {
      expect(new URL(url, manifestUrl).pathname, url).toMatch(/^\/flashcardo\//);
    }
  });

  test('US-1.1.5: every file the installed app needs is served under /flashcardo/', async ({ page, app }) => {
    await page.goto(app.appUrl);
    await waitForActiveServiceWorker(page);
    await page.reload();
    await page.waitForLoadState('networkidle');
    const paths = app.requests.map((served) => served.path);
    expect(paths).toContain('/flashcardo/sw.js');
    expect(paths).toContain('/flashcardo/manifest.webmanifest');
    for (const icon of APP_ICONS) expect(paths).toContain(`/flashcardo/${icon.src}`);
    for (const served of app.requests) {
      if (served.path === '/flashcardo') {
        expect(served.status).toBe(301);
      } else {
        expect(served.path, 'served path').toMatch(/^\/flashcardo\//);
        expect(served.status, served.path).toBeLessThan(400);
      }
    }
    expect(app.requests.filter((served) => served.path === '/flashcardo').length).toBeLessThanOrEqual(1);
  });
});
