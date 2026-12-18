/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// T-1-03 only: T-1-04 replaces __APP_VERSION__ with __BUILD_INFO__ (ADR-005).
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

export default defineConfig({
  base: '/flashcardo/',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { sourcemap: false },
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**', 'tools/lib/**'],
      exclude: ['src/main.tsx', 'src/vite-env.d.ts', 'src/domain/types.ts'],
      reporter: ['text', 'html', 'json-summary'],
    },
  },
});
