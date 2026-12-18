/**
 * Post-deploy wait (ADR-004; US-1.4.1, US-1.7.4): polls <page_url>version.json until it serves the pushed commit,
 * at most 15 minutes after the push.
 *
 *   node tools/wait-for-deploy.ts <page_url> <sha> <pushed_at_seconds> [--interval-ms <n>]
 *
 * Runs with plain `node` (Node 26 type stripping): erasable TypeScript only, `node:` imports only, no repo imports.
 */
import { pathToFileURL } from 'node:url';

export const DEPLOY_DEADLINE_MS = 15 * 60 * 1000;
const DEFAULT_INTERVAL_MS = 15_000;

function sha7(sha: string): string {
  return sha.trim().toLowerCase().slice(0, 7);
}

function parsePushedAtMs(pushedAtSeconds: string | undefined): number | null {
  const text = (pushedAtSeconds ?? '').trim();
  return /^\d+$/.test(text) ? Number(text) * 1000 : null;
}

function commitOf(body: unknown): unknown {
  return typeof body === 'object' && body !== null ? (body as { commit?: unknown }).commit : undefined;
}

export function isDeployed(body: unknown, sha: string): boolean {
  return commitOf(body) === sha7(sha);
}

export function deadlineMs(pushedAtSeconds: string | undefined, nowMs: number): number {
  const pushedAtMs = parsePushedAtMs(pushedAtSeconds);
  return (pushedAtMs ?? nowMs) + DEPLOY_DEADLINE_MS;
}

export interface WaitOptions {
  readonly pageUrl: string;
  readonly sha: string;
  readonly pushedAtSeconds: string | undefined;
  readonly fetchFn: (url: string, init: { cache: 'no-store' }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;
  readonly now: () => number;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (line: string) => void;
  readonly intervalMs?: number;
}

/** Resolves true when the page serves the pushed commit before the deadline. Always makes at least one attempt. */
export async function waitForDeploy(options: WaitOptions): Promise<boolean> {
  const { pageUrl, sha, pushedAtSeconds, fetchFn, now, sleep, log } = options;
  const intervalMs = options.intervalMs ?? DEFAULT_INTERVAL_MS;
  const base = pageUrl.endsWith('/') ? pageUrl : pageUrl + '/';
  const started = now();
  const pushedAtMs = parsePushedAtMs(pushedAtSeconds);
  const deadline = deadlineMs(pushedAtSeconds, started);
  const expected = sha7(sha);
  for (;;) {
    const url = new URL('version.json?t=' + now(), base).href;
    let served: string;
    try {
      const response = await fetchFn(url, { cache: 'no-store' });
      if (response.ok) {
        const body = await response.json();
        if (isDeployed(body, sha)) {
          const seconds = Math.round((now() - (pushedAtMs ?? started)) / 1000);
          const since = pushedAtMs === null ? 'after the deploy step' : 'after the push';
          log(`Served commit ${expected} at ${url} ${seconds} s ${since}`);
          return true;
        }
        served = `commit ${JSON.stringify(commitOf(body))}`;
      } else {
        served = 'an error response';
      }
    } catch (error) {
      served = `no response (${error instanceof Error ? error.message : String(error)})`;
    }
    const remaining = deadline - now();
    if (remaining <= 0) {
      log(
        `Not yet: ${url} serves ${served}, expected commit ${expected}. Deadline passed (15 minutes after the push).`,
      );
      return false;
    }
    log(`Not yet: ${url} serves ${served}, expected commit ${expected}. Next attempt in ${intervalMs} ms.`);
    await sleep(Math.min(intervalMs, remaining));
  }
}

/* v8 ignore start -- CLI wiring (argv, real fetch, real timers); the logic above is unit-tested. */
async function main(argv: readonly string[]): Promise<number> {
  const [pageUrl, sha, pushedAtSeconds, flag, value] = argv;
  const validFlag = flag === undefined || (flag === '--interval-ms' && value !== undefined && /^\d+$/.test(value));
  if (pageUrl === undefined || sha === undefined || !validFlag || argv.length > 5) {
    console.error('Usage: node tools/wait-for-deploy.ts <page_url> <sha> <pushed_at_seconds> [--interval-ms <n>]');
    return 1;
  }
  const served = await waitForDeploy({
    pageUrl,
    sha,
    pushedAtSeconds,
    fetchFn: (url, init) => fetch(url, init),
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (line) => console.log(line),
    intervalMs: value === undefined ? undefined : Number(value),
  });
  return served ? 0 : 1;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
/* v8 ignore stop */
