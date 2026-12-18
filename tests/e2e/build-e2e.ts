/**
 * Builds the two e2e deployments dist-e2e/a and dist-e2e/b (ADR-003) and writes dist-e2e/builds.json.
 * Run with: tsx tests/e2e/build-e2e.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

type BuildName = 'a' | 'b';

const BUILD_ENV: Readonly<Record<BuildName, { FLASHCARDO_COMMIT: string; FLASHCARDO_BUILT_AT: string }>> = {
  a: { FLASHCARDO_COMMIT: 'aaaaaaa', FLASHCARDO_BUILT_AT: '2026-01-01T10:00:00.000Z' },
  b: { FLASHCARDO_COMMIT: 'bbbbbbb', FLASHCARDO_BUILT_AT: '2026-01-01T11:00:00.000Z' },
};

const names: readonly BuildName[] = ['a', 'b'];
const builds: Partial<Record<BuildName, { commit: string; builtAt: string }>> = {};

for (const name of names) {
  const env = BUILD_ENV[name];
  execFileSync(
    process.execPath,
    [resolve('node_modules/vite/bin/vite.js'), 'build', '--outDir', `dist-e2e/${name}`, '--emptyOutDir'],
    { stdio: 'inherit', env: { ...process.env, ...env } },
  );
  builds[name] = { commit: env.FLASHCARDO_COMMIT, builtAt: env.FLASHCARDO_BUILT_AT };
}

mkdirSync('dist-e2e', { recursive: true });
writeFileSync('dist-e2e/builds.json', JSON.stringify(builds, null, 2) + '\n');
