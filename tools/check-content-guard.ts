/**
 * Repository content guard CLI (ADR-004; R24, US-1.6.1, US-1.6.2, US-1.6.5).
 *
 *   tsx tools/check-content-guard.ts [--repo <dir>]
 *
 * Exit 0: no violation. Exit 1: one stderr line per violation. Exit 2: bad arguments or git failed.
 */
import { resolve } from 'node:path';
import { collectPaths, runGuard, type GuardViolation } from './lib/guard.js';

function parseRepoDir(args: readonly string[]): string | null {
  if (args.length === 0) return process.cwd();
  if (args.length === 2 && args[0] === '--repo' && args[1] !== undefined && args[1] !== '') return resolve(args[1]);
  return null;
}

function main(): number {
  const repoDir = parseRepoDir(process.argv.slice(2));
  if (repoDir === null) {
    console.error('Usage: tsx tools/check-content-guard.ts [--repo <dir>]');
    return 2;
  }
  let violations: GuardViolation[];
  let checked: number;
  try {
    violations = runGuard(repoDir);
    checked = collectPaths(repoDir).all.length;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Content guard: git failed in ${repoDir}: ${message}`);
    return 2;
  }
  if (violations.length > 0) {
    for (const found of violations) console.error(`${found.rule}: ${found.path} — ${found.message}`);
    console.error(`Content guard: ${violations.length} violation(s)`);
    return 1;
  }
  console.log(`Content guard: OK (${checked} paths checked)`);
  return 0;
}

process.exitCode = main();
