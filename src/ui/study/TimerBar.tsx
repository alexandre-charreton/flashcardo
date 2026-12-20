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

  const remaining = Math.max(0, allowedMs - (now - startedAt));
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
