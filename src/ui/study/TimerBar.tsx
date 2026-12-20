/** The time bar of a timed question (R22, R23; ADR-015 §1). Repaints each frame from the injected clock. */
import type * as React from 'react';
import { useEffect, useState } from 'react';
import { secondsLeftLabel, timerColour } from '../../domain/timer';
import type { Clock } from '../../domain/types';
import styles from './Study.module.css';

export function TimerBar({
  allowedMs,
  startedAt,
  clock,
  stopped,
}: {
  readonly allowedMs: number;
  readonly startedAt: number;
  readonly clock: Clock;
  /** After an answer the bar stays as it was. */
  readonly stopped: boolean;
}): React.JSX.Element {
  const [now, setNow] = useState(() => clock.now());
  useEffect(() => {
    if (stopped) return;
    let frame = requestAnimationFrame(function tick() {
      setNow(clock.now());
      frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [stopped, clock]);

  // The moment the bar stopped, read once from the clock: the last frame can be up to a frame before an answer or the
  // time-out, and a frozen bar would keep that stale value ("1 s" next to "Time is up"). Set during render, the React
  // pattern for state that follows a prop.
  const [stoppedAt, setStoppedAt] = useState<number | null>(() => (stopped ? clock.now() : null));
  if (stopped && stoppedAt === null) setStoppedAt(clock.now());
  if (!stopped && stoppedAt !== null) setStoppedAt(null);

  const shown = stopped ? (stoppedAt ?? now) : now;
  const remaining = Math.max(0, allowedMs - (shown - startedAt));
  const share = allowedMs > 0 ? (remaining / allowedMs) * 100 : 0;
  return (
    <div className={styles.timer} role="timer" aria-label="Time left" data-colour={timerColour(remaining, allowedMs)}>
      <div className={styles.timerTrack}>
        <div className={styles.timerFill} data-testid="timer-fill" style={{ width: `${share}%` }} />
      </div>
      <span className={styles.timerLabel}>{secondsLeftLabel(remaining)}</span>
    </div>
  );
}
