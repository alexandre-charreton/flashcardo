/**
 * Starts Vitest from one canonical spelling of the working directory (ADR-003, "Known local issues").
 *
 *   tsx tools/run-vitest.ts <vitest arguments>
 *
 * On Windows the same folder can be reached as `f:\…` and `F:\…`. Vitest then sees its files under two spellings and
 * may load its runner twice ("Vitest failed to find the current suite"). Upper-casing the drive letter avoids that.
 */
import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** "f:\\x" → "F:\\x"; anything without a lower-case drive letter is returned unchanged. */
export function upperCaseDriveLetter(path: string): string {
  return /^[a-z]:/.test(path) ? path.charAt(0).toUpperCase() + path.slice(1) : path;
}

export function normalizeCwd(cwd: string, platform: NodeJS.Platform): string {
  if (platform !== 'win32') return cwd;
  return upperCaseDriveLetter(realpathSync.native(cwd));
}

/* v8 ignore start -- process wiring; normalizeCwd is unit-tested. */
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cwd = normalizeCwd(process.cwd(), process.platform);
  // Resolve Vitest from the canonical directory too: a lower-case script path with an upper-case cwd (or the reverse)
  // is exactly the mix of spellings that breaks Vitest (measured in T-1-06).
  const result = spawnSync(
    process.execPath,
    [resolve(cwd, 'node_modules/vitest/vitest.mjs'), ...process.argv.slice(2)],
    {
      cwd,
      stdio: 'inherit',
    },
  );
  if (result.error) console.error(result.error.message);
  process.exitCode = result.status ?? 1;
}
/* v8 ignore stop */
