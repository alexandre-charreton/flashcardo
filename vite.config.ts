/// <reference types="vitest/config" />
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { APP_MANIFEST } from './src/app/manifest.ts';
import { CONTENT_SECURITY_POLICY } from './src/app/csp.ts';
import { formatVersionLabel, shortCommit, type BuildInfo } from './src/domain/version.ts';

/** Full SHA of HEAD, or undefined when git is not available (ADR-005). */
function gitHead(): string | undefined {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return undefined;
  }
}

function readBuildInfo(): BuildInfo {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  return {
    version: pkg.version,
    builtAt: process.env.FLASHCARDO_BUILT_AT ?? new Date().toISOString(),
    commit: shortCommit(process.env.FLASHCARDO_COMMIT ?? process.env.GITHUB_SHA ?? gitHead()),
  };
}

/** Emits dist/version.json = { version, builtAt, commit, label } (ADR-005). */
const versionJson = (info: BuildInfo): Plugin => ({
  name: 'flashcardo-version-json',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ ...info, label: formatVersionLabel(info) }, null, 2) + '\n',
    });
  },
});

// Computed once per config load, so the page and version.json always agree.
const buildInfo = readBuildInfo();

export default defineConfig({
  base: '/flashcardo/',
  plugins: [
    react(),
    // ADR-017 §5: the CSP goes into the built page only; the dev server keeps its inline HMR preamble.
    {
      name: 'flashcardo-csp',
      apply: 'build',
      transformIndexHtml: () => [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_SECURITY_POLICY },
          injectTo: 'head-prepend',
        },
      ],
    },
    versionJson(buildInfo),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'prompt',
      injectRegister: false,
      manifest: APP_MANIFEST,
      // The icons are precached through globPatterns; the plugin default would list them a second time (ADR-005).
      includeManifestIcons: false,
      includeAssets: [],
      devOptions: { enabled: false },
      workbox: {
        // version.json is deliberately not precached (ADR-005).
        globPatterns: ['**/*.{html,js,css,svg,png,webmanifest}'],
        // The plugin adds manifest.webmanifest to the precache itself; the glob would list it a second time.
        globIgnores: ['manifest.webmanifest'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        skipWaiting: false,
        clientsClaim: true,
      },
    }),
  ],
  define: { __BUILD_INFO__: JSON.stringify(buildInfo) },
  build: { sourcemap: false },
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
    restoreMocks: true,
    // No unit test waits in real time (fake timers), so the timeout only catches hangs. Property tests (many seeds) and
    // git-based guard tests take 1–3 s alone but 7–10 s in the full parallel run on the dev PC (T-4-04 dev report).
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      include: ['src/**', 'tools/lib/**', 'tools/wait-for-deploy.ts'],
      exclude: [
        'src/main.tsx',
        'src/vite-env.d.ts',
        'src/domain/types.ts',
        'src/app/PwaRoot.tsx',
        'src/app/update/useUpdatePrompt.ts',
      ],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: {
        'src/domain/**': { statements: 95, branches: 95, functions: 95, lines: 95 },
        'src/content/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
        'src/data/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
        'tools/lib/pack/**': { statements: 90, branches: 90, functions: 90, lines: 90 },
      },
    },
  },
});
