import { readFileSync } from 'node:fs';
import { checkDist, readDistFiles } from '../../tools/lib/dist-check';
import { expect, test } from './fixtures';

// eslint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixture argument.
test('US-1.6.3, R24: both e2e deployments pass the published-app check', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'file check, not a browser check: run it once');
  for (const name of ['a', 'b']) {
    const files = readDistFiles(`dist-e2e/${name}`);
    expect(files.map((f) => f.path)).toContain('version.json');
    expect(checkDist(files), `dist-e2e/${name}`).toEqual([]);
  }
});

// eslint-disable-next-line no-empty-pattern -- Playwright requires an object pattern for the fixture argument.
test('US-1.1.5: the service worker precaches every app file exactly once', ({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'file check, not a browser check: run it once');
  const sw = readFileSync('dist-e2e/a/sw.js', 'utf8');
  const list = /precacheAndRoute\(\[([^\]]*)\]/.exec(sw)?.[1] ?? '';
  const urls = [...list.matchAll(/url:"([^"]+)"/g)].map((match) => match[1]);
  expect(urls.length, 'precache entries').toBeGreaterThan(0);
  const duplicates = urls.filter((url, index) => urls.indexOf(url) !== index);
  expect(duplicates, 'URLs precached more than once').toEqual([]);
  for (const required of [
    'index.html',
    'manifest.webmanifest',
    'favicon.svg',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
  ]) {
    expect(urls, required).toContain(required);
  }
  expect(urls).not.toContain('version.json');
});
