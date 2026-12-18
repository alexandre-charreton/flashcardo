/**
 * Generates the PNG app icons from the SVG sources in tools/icons/ (T-1-06, ADR-001) and copies the favicon.
 *
 *   npm run icons
 *
 * The outputs are committed: public/icons/*.png and public/favicon.svg.
 */
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { chromium } from '@playwright/test';

interface Target {
  readonly svg: string;
  readonly out: string;
  readonly size: number;
}

const TARGETS: readonly Target[] = [
  { svg: 'tools/icons/icon.svg', out: 'public/icons/icon-192.png', size: 192 },
  { svg: 'tools/icons/icon.svg', out: 'public/icons/icon-512.png', size: 512 },
  { svg: 'tools/icons/icon-maskable.svg', out: 'public/icons/icon-maskable-512.png', size: 512 },
];

async function main(): Promise<void> {
  const browser = await chromium.launch();
  try {
    for (const { svg, out, size } of TARGETS) {
      const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
      const data = readFileSync(svg).toString('base64');
      await page.setContent(
        `<!doctype html><html><body style="margin:0;background:transparent">` +
          `<img width="${size}" height="${size}" style="display:block" src="data:image/svg+xml;base64,${data}">` +
          `</body></html>`,
      );
      await page.locator('img').evaluate((img: HTMLImageElement) =>
        img.complete && img.naturalWidth > 0
          ? undefined
          : new Promise<void>((resolve, reject) => {
              img.addEventListener('load', () => resolve());
              img.addEventListener('error', () => reject(new Error('icon SVG failed to load')));
            }),
      );
      mkdirSync(dirname(out), { recursive: true });
      await page.screenshot({ path: out, type: 'png', omitBackground: true });
      await page.close();
      console.log(`${out} (${size}x${size}) from ${svg}`);
    }
  } finally {
    await browser.close();
  }
  copyFileSync('tools/icons/icon.svg', 'public/favicon.svg');
  console.log('public/favicon.svg copied from tools/icons/icon.svg');
}

await main();
