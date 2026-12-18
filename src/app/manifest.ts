/** Web app manifest of Flashcardo (ADR-001; US-1.2.4, US-1.1.5). Used by vite.config.ts and by the tests. */
import type { ManifestOptions } from 'vite-plugin-pwa';

export const APP_BASE = '/flashcardo/';

export interface AppIcon {
  readonly src: string;
  readonly sizes: '192x192' | '512x512';
  readonly type: 'image/png';
  readonly purpose: 'any' | 'maskable';
  readonly file: string /* path under public/, for tests */;
}

export const APP_ICONS: readonly AppIcon[] = [
  { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any', file: 'public/icons/icon-192.png' },
  { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any', file: 'public/icons/icon-512.png' },
  {
    src: 'icons/icon-maskable-512.png',
    sizes: '512x512',
    type: 'image/png',
    purpose: 'maskable',
    file: 'public/icons/icon-maskable-512.png',
  },
];

export const APP_MANIFEST: Partial<ManifestOptions> = {
  id: APP_BASE,
  name: 'Flashcardo',
  short_name: 'Flashcardo',
  description: 'Japanese flashcards with spaced repetition',
  lang: 'en',
  start_url: APP_BASE,
  scope: APP_BASE,
  display: 'standalone',
  background_color: '#ffffff',
  theme_color: '#3949ab',
  icons: APP_ICONS.map(({ src, sizes, type, purpose }) => ({ src, sizes, type, purpose })),
};
