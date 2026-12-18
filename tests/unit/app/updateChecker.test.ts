import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  UPDATE_CHECK_INTERVAL_MS,
  startUpdateChecks,
  type UpdateCheckEnv,
} from '../../../src/app/update/updateChecker';

/** A fake environment: the hourly timer uses fake timers, the visible/online events are fired by the test. */
function fakeEnv() {
  const visible = new Set<() => void>();
  const online = new Set<() => void>();
  const timers = new Set<ReturnType<typeof setInterval>>();
  let isOnline = true;
  const env: UpdateCheckEnv = {
    every(ms, fn) {
      const id = setInterval(fn, ms);
      timers.add(id);
      return () => {
        clearInterval(id);
        timers.delete(id);
      };
    },
    onBecameVisible(fn) {
      visible.add(fn);
      return () => visible.delete(fn);
    },
    onOnline(fn) {
      online.add(fn);
      return () => online.delete(fn);
    },
    isOnline: () => isOnline,
  };
  return {
    env,
    becomeVisible: () => visible.forEach((fn) => fn()),
    comeOnline: () => online.forEach((fn) => fn()),
    setOnline: (value: boolean) => {
      isOnline = value;
    },
    counts: () => ({ visible: visible.size, online: online.size, timers: timers.size }),
  };
}

/** A check whose promises the test settles by hand. */
function controllableCheck() {
  const settlers: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const check = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        settlers.push({ resolve, reject });
      }),
  );
  return {
    check,
    resolveLast: async () => {
      settlers.at(-1)?.resolve();
      await vi.advanceTimersByTimeAsync(0);
    },
    rejectLast: async () => {
      settlers.at(-1)?.reject(new Error('synthetic network failure'));
      await vi.advanceTimersByTimeAsync(0);
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('update checks', () => {
  it('US-1.4.2: while the app stays open it checks for a new version every hour', async () => {
    const { env } = fakeEnv();
    const { check, resolveLast } = controllableCheck();
    startUpdateChecks(check, env);
    expect(UPDATE_CHECK_INTERVAL_MS).toBe(3_600_000);
    await vi.advanceTimersByTimeAsync(59 * 60_000 + 59_000);
    expect(check).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(check).toHaveBeenCalledTimes(1);
    await resolveLast();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('US-1.4.2: returning to the foreground checks for a new version', () => {
    const fake = fakeEnv();
    const { check } = controllableCheck();
    startUpdateChecks(check, fake.env);
    fake.becomeVisible();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('US-1.4.2: the network coming back checks for a new version', () => {
    const fake = fakeEnv();
    const { check } = controllableCheck();
    startUpdateChecks(check, fake.env);
    fake.comeOnline();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('US-1.4.2: no check runs at start (the browser checks on open)', async () => {
    const fake = fakeEnv();
    const { check } = controllableCheck();
    startUpdateChecks(check, fake.env, { intervalMs: 1_000 });
    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(999);
    expect(check).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(check).toHaveBeenCalledTimes(1); // the custom interval is used
  });

  it('US-1.4.7: offline, no check is made', async () => {
    const fake = fakeEnv();
    const { check } = controllableCheck();
    startUpdateChecks(check, fake.env);
    fake.setOnline(false);
    fake.becomeVisible();
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS);
    expect(check).not.toHaveBeenCalled();
    fake.setOnline(true);
    fake.comeOnline();
    expect(check).toHaveBeenCalledTimes(1);
  });

  it('US-1.4.7: a failed check is swallowed and the next trigger checks again', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const fake = fakeEnv();
      const { check, rejectLast } = controllableCheck();
      startUpdateChecks(check, fake.env);
      fake.becomeVisible();
      await rejectLast();
      fake.becomeVisible();
      expect(check).toHaveBeenCalledTimes(2);
      await rejectLast();
      await vi.advanceTimersByTimeAsync(0);
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('US-1.4.5: overlapping triggers do not start a second check while one is pending', async () => {
    const fake = fakeEnv();
    const { check, resolveLast } = controllableCheck();
    startUpdateChecks(check, fake.env);
    fake.becomeVisible();
    fake.comeOnline();
    fake.becomeVisible();
    await vi.advanceTimersByTimeAsync(UPDATE_CHECK_INTERVAL_MS);
    expect(check).toHaveBeenCalledTimes(1);
    await resolveLast();
    fake.comeOnline();
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('US-1.4.5: stop removes the timer and every listener', async () => {
    const fake = fakeEnv();
    const { check } = controllableCheck();
    const stop = startUpdateChecks(check, fake.env);
    expect(fake.counts()).toEqual({ visible: 1, online: 1, timers: 1 });
    stop();
    expect(fake.counts()).toEqual({ visible: 0, online: 0, timers: 0 });
    fake.becomeVisible();
    fake.comeOnline();
    await vi.advanceTimersByTimeAsync(3 * UPDATE_CHECK_INTERVAL_MS);
    expect(check).not.toHaveBeenCalled();
  });
});
