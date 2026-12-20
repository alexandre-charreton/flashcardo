// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TimerBar } from '../../../src/ui/study/TimerBar';
import { fixedClock } from '../../support/study-services';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('TimerBar', () => {
  it('R22: when the bar stops at the time-out it shows 0 s and an empty bar, not the last frame before it', () => {
    const clock = fixedClock(0);
    const bar = (stopped: boolean) => <TimerBar allowedMs={12_000} startedAt={0} clock={clock} stopped={stopped} />;
    const { rerender } = render(bar(false));
    clock.set(11_990);
    act(() => {
      vi.advanceTimersToNextFrame();
    });
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('1 s');
    clock.set(12_000);
    rerender(bar(true));
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('0 s');
    expect(screen.getByTestId('timer-fill').style.width).toBe('0%');
  });

  it('R22: when the bar stops at an answer it keeps the time left at that moment', () => {
    const clock = fixedClock(0);
    const bar = (stopped: boolean) => <TimerBar allowedMs={12_000} startedAt={0} clock={clock} stopped={stopped} />;
    const { rerender } = render(bar(false));
    clock.set(4_000);
    rerender(bar(true));
    clock.set(9_000);
    act(() => {
      vi.advanceTimersToNextFrame();
    });
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('8 s');
    expect(parseFloat(screen.getByTestId('timer-fill').style.width)).toBeCloseTo((8 / 12) * 100, 3);
  });
});
