// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserUpdateEnv } from '../../../src/app/update/updateChecker';

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

afterEach(() => {
  vi.useRealTimers();
});

describe('browserUpdateEnv', () => {
  it('US-1.4.2: browserUpdateEnv reacts to visibilitychange only when visible, and to online', () => {
    vi.useFakeTimers();
    const env = browserUpdateEnv(window);
    const onVisible = vi.fn();
    const onOnline = vi.fn();
    const onTick = vi.fn();
    const stopVisible = env.onBecameVisible(onVisible);
    const stopOnline = env.onOnline(onOnline);
    const stopTimer = env.every(1_000, onTick);

    setVisibility('hidden');
    expect(onVisible).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(onVisible).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('online'));
    expect(onOnline).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(2_000);
    expect(onTick).toHaveBeenCalledTimes(2);

    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    expect(env.isOnline()).toBe(false);
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true);
    expect(env.isOnline()).toBe(true);

    stopVisible();
    stopOnline();
    stopTimer();
    setVisibility('visible');
    window.dispatchEvent(new Event('online'));
    vi.advanceTimersByTime(5_000);
    expect(onVisible).toHaveBeenCalledTimes(1);
    expect(onOnline).toHaveBeenCalledTimes(1);
    expect(onTick).toHaveBeenCalledTimes(2);
  });
});
