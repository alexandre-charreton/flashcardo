import { describe, expect, it } from 'vitest';
import { timeAgo } from '../../../src/ui/timeAgo';

const NOW = Date.parse('2026-12-20T09:00:00.000Z');
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe('timeAgo', () => {
  it('R3: timeAgo gives just now, minutes, hours and days ago', () => {
    expect(timeAgo(NOW, null)).toBe('Never');
    expect(timeAgo(NOW, NOW)).toBe('just now');
    expect(timeAgo(NOW, NOW - 59_999)).toBe('just now');
    expect(timeAgo(NOW, NOW - MIN)).toBe('1 minute ago');
    expect(timeAgo(NOW, NOW - 59 * MIN)).toBe('59 minutes ago');
    expect(timeAgo(NOW, NOW - HOUR)).toBe('1 hour ago');
    expect(timeAgo(NOW, NOW - 23 * HOUR - 59 * MIN)).toBe('23 hours ago');
    expect(timeAgo(NOW, NOW - DAY)).toBe('1 day ago');
    expect(timeAgo(NOW, NOW - 2 * DAY - 5 * HOUR)).toBe('2 days ago');
    expect(timeAgo(NOW, NOW - 400 * DAY)).toBe('400 days ago');
  });

  it('R3: a time in the future (another device with a fast clock) reads as just now', () => {
    expect(timeAgo(NOW, NOW + 5 * MIN)).toBe('just now');
  });
});
