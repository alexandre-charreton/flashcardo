/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/flashcardo/',
  plugins: [react()],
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
