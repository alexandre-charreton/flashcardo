/** R3, R51: how long ago the last activity was, in words. Pure; `now` comes from the injected clock. */
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const plural = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

export function timeAgo(now: number, then: number | null): string {
  if (then === null) return 'Never';
  const elapsed = now - then;
  if (elapsed < MINUTE) return 'just now'; // also a time ahead of this device's clock
  if (elapsed < HOUR) return plural(Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), 'hour');
  return plural(Math.floor(elapsed / DAY), 'day');
}
