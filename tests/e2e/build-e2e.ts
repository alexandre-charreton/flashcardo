/**
 * Builds the two e2e deployments dist-e2e/a and dist-e2e/b (ADR-003), runs the published-app check on each (ADR-004)
 * and writes dist-e2e/builds.json.
 * Run with: tsx tests/e2e/build-e2e.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { formatVersionLabel, type BuildInfo } from '../../src/domain/version';
import { checkDist, readDistFiles } from '../../tools/lib/dist-check';

type BuildName = 'a' | 'b';

const BUILD_ENV: Readonly<Record<BuildName, { FLASHCARDO_COMMIT: string; FLASHCARDO_BUILT_AT: string }>> = {
  a: { FLASHCARDO_COMMIT: 'aaaaaaa', FLASHCARDO_BUILT_AT: '2026-01-01T10:00:00.000Z' },
  b: { FLASHCARDO_COMMIT: 'bbbbbbb', FLASHCARDO_BUILT_AT: '2026-01-01T11:00:00.000Z' },
};

const names: readonly BuildName[] = ['a', 'b'];
const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const builds: Partial<Record<BuildName, BuildInfo & { label: string }>> = {};

for (const name of names) {
  const env = BUILD_ENV[name];
  execFileSync(
    process.execPath,
    [resolve('node_modules/vite/bin/vite.js'), 'build', '--outDir', `dist-e2e/${name}`, '--emptyOutDir'],
    // A fake Google client id: the e2e flows stand in for Google with Playwright routes (ADR-017 §6).
    {
      stdio: 'inherit',
      env: { ...process.env, ...env, VITE_GOOGLE_CLIENT_ID: 'e2e-client.apps.googleusercontent.com' },
    },
  );
  const violations = checkDist(readDistFiles(`dist-e2e/${name}`));
  if (violations.length > 0) {
    const lines = violations.map((found) => `${found.rule}: ${found.path} — ${found.message}`);
    throw new Error(`Published-app check failed for dist-e2e/${name}:\n${lines.join('\n')}`);
  }
  const info: BuildInfo = { version, builtAt: env.FLASHCARDO_BUILT_AT, commit: env.FLASHCARDO_COMMIT };
  builds[name] = { ...info, label: formatVersionLabel(info) };
}

mkdirSync('dist-e2e', { recursive: true });
writeFileSync('dist-e2e/builds.json', JSON.stringify(builds, null, 2) + '\n');
