import { defineConfig, globalIgnores } from 'eslint/config';
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default defineConfig([
  globalIgnores([
    'node_modules/**',
    'content-src/**',
    'dist/**',
    'dist-e2e/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
  ]),
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  { files: ['tools/**/*.ts', 'tests/**/*.{ts,tsx}', '*.config.ts'], languageOptions: { globals: globals.node } },
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Inject a Clock (src/domain/types.ts).' },
        { object: 'Math', property: 'random', message: 'Inject an Rng (src/domain/types.ts).' },
        { object: 'performance', property: 'now', message: 'Inject a Clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Inject a Clock.' },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
        'location',
        'self',
        'setTimeout',
        'setInterval',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-*', 'react/*', 'dexie', 'virtual:*', 'zod'], message: 'src/domain is pure TS.' },
            {
              group: ['**/app/**', '**/ui/**', '**/data/**', '**/sync/**', '**/content/**'],
              message: 'src/domain must not depend on other layers.',
            },
          ],
        },
      ],
    },
  },
  {
    // ADR-016, ADR-017: sync gets its port, repositories, clock and fetch injected; no storage, UI or browser globals.
    files: ['src/sync/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Use the injected clock.' },
        { object: 'Math', property: 'random', message: 'Inject randomness.' },
        { object: 'performance', property: 'now', message: 'Use the injected clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: 'Use the injected clock.' },
      ],
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'navigator',
        'localStorage',
        'sessionStorage',
        'indexedDB',
        'fetch',
        'location',
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-*', 'react/*', 'dexie', 'virtual:*'], message: 'src/sync is framework-free.' },
            {
              group: ['**/app/**', '**/ui/**', '**/data/db', '**/data/dexie*'],
              message: 'src/sync uses the repository interfaces only.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'dexie',
                'fake-indexeddb*',
                '**/data/db',
                '**/data/dexieRepository',
                '**/data/dexieProgressRepository',
                '**/data/dexieSyncStateRepository',
              ],
              message: 'UI talks to storage only through the repository interfaces (ADR-008, ADR-014).',
            },
          ],
        },
      ],
      // ADR-014 §5: time, randomness and storage come from the injected services.
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Use the injected clock (useAppServices().clock).' },
        { object: 'Math', property: 'random', message: 'Use the injected rng (useAppServices().rng).' },
        { object: 'performance', property: 'now', message: 'Use the injected clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Use the injected clock.',
        },
      ],
      'no-restricted-globals': ['error', 'localStorage', 'sessionStorage', 'indexedDB'],
    },
  },
  {
    files: ['tests/e2e/**/*.spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.property.name=/^(newContext|launchPersistentContext)$/]',
          message: 'Use the newContext fixture from ./fixtures so consoleErrors watches the context (ADR-003)',
        },
      ],
    },
  },
  { files: ['**/*.js', '**/*.mjs'], extends: [tseslint.configs.disableTypeChecked] },
]);
