/** Typed reader for dist-e2e/builds.json, written by tests/e2e/build-e2e.ts. */
import { readFileSync } from 'node:fs';
import type { BuildInfo } from '../../src/domain/version';

export type E2eBuild = BuildInfo & { readonly label: string };

export function readBuilds(): Record<'a' | 'b', E2eBuild> {
  return JSON.parse(readFileSync('dist-e2e/builds.json', 'utf8')) as Record<'a' | 'b', E2eBuild>;
}
