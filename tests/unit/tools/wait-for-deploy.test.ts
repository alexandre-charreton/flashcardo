import { describe, expect, it } from 'vitest';
import {
  DEPLOY_DEADLINE_MS,
  deadlineMs,
  isDeployed,
  waitForDeploy,
  type WaitOptions,
} from '../../../tools/wait-for-deploy';

const SHA = '3F2A9C1D5E6F7A8B9C0D1E2F3A4B5C6D7E8F9A0B';
const PUSHED_AT_S = 1_766_000_000;
const PUSHED_AT_MS = PUSHED_AT_S * 1000;

type Reply = { commit: unknown } | 'error' | 'not-ok';

/** A fake clock that only moves when the code under test sleeps, and a scripted version.json. */
function harness(replies: readonly Reply[], startMs: number, overrides: Partial<WaitOptions> = {}) {
  let clock = startMs;
  const urls: string[] = [];
  const sleeps: number[] = [];
  const lines: string[] = [];
  const options: WaitOptions = {
    pageUrl: 'https://example.invalid/flashcardo',
    sha: SHA,
    pushedAtSeconds: String(PUSHED_AT_S),
    fetchFn: (url, init) => {
      expect(init).toEqual({ cache: 'no-store' });
      urls.push(url);
      const reply = replies[Math.min(urls.length - 1, replies.length - 1)];
      if (reply === 'error') return Promise.reject(new Error('connection refused'));
      if (reply === 'not-ok') return Promise.resolve({ ok: false, json: () => Promise.resolve(null) });
      return Promise.resolve({ ok: true, json: () => Promise.resolve(reply) });
    },
    now: () => clock,
    sleep: (ms) => {
      sleeps.push(ms);
      clock += ms;
      return Promise.resolve();
    },
    log: (line) => lines.push(line),
    ...overrides,
  };
  return { options, urls, sleeps, lines, now: () => clock };
}

describe('wait for deploy', () => {
  it('US-1.4.1: the deploy check succeeds when version.json shows the pushed commit', async () => {
    const h = harness([{ commit: '3f2a9c1' }], PUSHED_AT_MS + 90_000);
    expect(await waitForDeploy(h.options)).toBe(true);
    expect(h.urls).toEqual([`https://example.invalid/flashcardo/version.json?t=${PUSHED_AT_MS + 90_000}`]);
    expect(h.sleeps).toEqual([]);
    expect(h.lines).toEqual([
      `Served commit 3f2a9c1 at https://example.invalid/flashcardo/version.json?t=${PUSHED_AT_MS + 90_000} 90 s after the push`,
    ]);
    expect(isDeployed({ commit: '3f2a9c1' }, ' 3f2a9c1d \n')).toBe(true);
    expect(isDeployed({ commit: '3F2A9C1' }, SHA)).toBe(false);
    expect(isDeployed(null, SHA)).toBe(false);
    expect(isDeployed('3f2a9c1', SHA)).toBe(false);
    expect(isDeployed({}, SHA)).toBe(false);
  });

  it('US-1.4.1: the deploy check keeps polling while the old version or an error is served', async () => {
    const h = harness(
      [{ commit: 'aaaaaaa' }, 'error', 'not-ok', { commit: 3 }, { commit: '3f2a9c1' }],
      PUSHED_AT_MS + 10_000,
      { pageUrl: 'https://example.invalid/flashcardo/' },
    );
    expect(await waitForDeploy(h.options)).toBe(true);
    expect(h.urls).toHaveLength(5);
    expect(h.sleeps).toEqual([15_000, 15_000, 15_000, 15_000]);
    expect(new Set(h.urls).size).toBe(5); // a new cache-busting query on every attempt
    expect(h.urls.every((url) => url.startsWith('https://example.invalid/flashcardo/version.json?t='))).toBe(true);
    expect(h.lines.slice(0, 4).every((line) => line.startsWith('Not yet: '))).toBe(true);
    expect(h.lines[0]).toContain('serves commit "aaaaaaa"');
    expect(h.lines[1]).toContain('no response (connection refused)');
    expect(h.lines[2]).toContain('an error response');
    expect(h.lines[4]).toMatch(/^Served commit 3f2a9c1 at .* 70 s after the push$/);
  });

  it('US-1.4.1: the deploy check fails 15 minutes after the push', async () => {
    const start = PUSHED_AT_MS + 60_000;
    const h = harness([{ commit: 'aaaaaaa' }], start, { intervalMs: 100_000 });
    expect(await waitForDeploy(h.options)).toBe(false);
    expect(h.now()).toBe(PUSHED_AT_MS + DEPLOY_DEADLINE_MS);
    expect(h.sleeps.every((ms) => ms <= 100_000)).toBe(true);
    expect(h.sleeps.at(-1)).toBe(40_000); // the last sleep stops exactly at the deadline
    expect(h.lines.at(-1)).toContain('Deadline passed');
    expect(deadlineMs(String(PUSHED_AT_S), 0)).toBe(PUSHED_AT_MS + 15 * 60 * 1000);
    expect(deadlineMs(` ${PUSHED_AT_S}\n`, 0)).toBe(PUSHED_AT_MS + 15 * 60 * 1000);
  });

  it('US-1.4.1: without a push time the deadline is 15 minutes from now', async () => {
    for (const missing of [undefined, '', 'yesterday', '-5', '1.5']) {
      expect(deadlineMs(missing, 1_000), String(missing)).toBe(1_000 + DEPLOY_DEADLINE_MS);
    }
    const never = harness([{ commit: 'aaaaaaa' }], 5_000, { pushedAtSeconds: '' });
    expect(await waitForDeploy(never.options)).toBe(false);
    expect(never.now()).toBe(5_000 + DEPLOY_DEADLINE_MS);
    const later = harness([{ commit: 'aaaaaaa' }, { commit: '3f2a9c1' }], 5_000, { pushedAtSeconds: undefined });
    expect(await waitForDeploy(later.options)).toBe(true);
    expect(later.lines.at(-1)).toMatch(/ 15 s after the deploy step$/);
  });

  it('US-1.4.1: the deploy check makes at least one attempt even after the deadline', async () => {
    const lateStart = PUSHED_AT_MS + DEPLOY_DEADLINE_MS + 1;
    const fails = harness([{ commit: 'aaaaaaa' }], lateStart, { pushedAtSeconds: String(PUSHED_AT_S) });
    expect(await waitForDeploy(fails.options)).toBe(false);
    expect(fails.urls).toHaveLength(1);
    expect(fails.sleeps).toEqual([]);
    const succeeds = harness([{ commit: '3f2a9c1' }], lateStart);
    expect(await waitForDeploy(succeeds.options)).toBe(true);
    expect(succeeds.urls).toHaveLength(1);
  });
});
