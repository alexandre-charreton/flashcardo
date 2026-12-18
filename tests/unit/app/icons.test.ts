import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_ICONS, APP_MANIFEST } from '../../../src/app/manifest';

const SOURCES = ['tools/icons/icon.svg', 'tools/icons/icon-maskable.svg'];
const ALLOWED_ELEMENTS = new Set(['svg', 'title', 'g', 'rect', 'circle', 'path']);
const FORBIDDEN = ['href', 'url(', 'data:', '<text', '<image', '<foreignObject', '<style', '<script', '@font-face'];
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  expect([...bytes.subarray(0, 8)], `${file} PNG signature`).toEqual(PNG_SIGNATURE);
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe('app icons', () => {
  it('US-1.2.5: the icon sources are geometric SVG with no picture, text or external reference', () => {
    for (const file of SOURCES) {
      const svg = readFileSync(file, 'utf8');
      const elements = [...svg.matchAll(/<([A-Za-z][\w:-]*)/g)].map((match) => match[1]);
      expect(elements.length, file).toBeGreaterThan(3);
      for (const element of elements) expect(ALLOWED_ELEMENTS.has(element ?? ''), `${file}: <${element}>`).toBe(true);
      for (const needle of FORBIDDEN) expect(svg, `${file}: ${needle}`).not.toContain(needle);
      const text = svg
        .replace(/<[^>]*>/g, ' ')
        .split(/\s+/)
        .filter((word) => word !== '');
      expect(text, file).toEqual(['Flashcardo']);
      expect(svg, file).toContain('<title>Flashcardo</title>');
    }
  });

  it('US-1.2.5: the favicon is the icon source', () => {
    expect(readFileSync('public/favicon.svg').equals(readFileSync('tools/icons/icon.svg'))).toBe(true);
  });

  it('US-1.2.4: every manifest icon exists as a PNG with the declared pixel size', () => {
    expect(APP_ICONS).toHaveLength(3);
    for (const icon of APP_ICONS) {
      expect(icon.file).toBe(`public/${icon.src}`);
      const [width, height] = icon.sizes.split('x').map(Number);
      expect(pngSize(icon.file), icon.file).toEqual({ width, height });
    }
  });

  it('US-1.2.4: the manifest declares a phone-size, a large and a maskable icon', () => {
    expect(APP_MANIFEST.icons).toEqual([
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
    expect(APP_MANIFEST).toMatchObject({
      name: 'Flashcardo',
      short_name: 'Flashcardo',
      display: 'standalone',
      start_url: '/flashcardo/',
      scope: '/flashcardo/',
      id: '/flashcardo/',
    });
  });
});
