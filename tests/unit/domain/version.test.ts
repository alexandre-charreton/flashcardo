import { describe, expect, it } from 'vitest';
import { formatVersionLabel, shortCommit, type BuildInfo } from '../../../src/domain/version';

const info: BuildInfo = { version: '0.1.0', builtAt: '2026-12-18T16:20:31.123Z', commit: '3f2a9c1' };

describe('version label', () => {
  it('US-1.5.1: the label shows the version number and the build date and time in UTC', () => {
    expect(formatVersionLabel(info)).toBe('v0.1.0 \u00B7 2026-12-18 16:20 UTC \u00B7 3f2a9c1');
  });

  it('US-1.5.1: the label keeps leading zeros and drops the seconds', () => {
    expect(formatVersionLabel({ ...info, builtAt: '2026-01-05T03:07:59.999Z' })).toBe(
      'v0.1.0 \u00B7 2026-01-05 03:07 UTC \u00B7 3f2a9c1',
    );
  });

  it('US-1.5.1: an unparsable build time gives "unknown date"', () => {
    for (const builtAt of ['', 'yesterday', '2026-12-18', '18/12/2026 16:20', '2026-12-18 16:20']) {
      expect(formatVersionLabel({ ...info, builtAt }), builtAt).toBe('v0.1.0 \u00B7 unknown date \u00B7 3f2a9c1');
    }
  });

  it('US-1.5.2: two builds from two different pushes have different labels', () => {
    const first = formatVersionLabel({ ...info, commit: 'aaaaaaa' });
    const second = formatVersionLabel({ ...info, commit: 'bbbbbbb' });
    expect(first).not.toBe(second);
  });

  it('US-1.5.2: shortCommit keeps 7 lower-case characters and falls back to dev', () => {
    expect(shortCommit('3f2a9c1d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b')).toBe('3f2a9c1');
    expect(shortCommit('3F2A9C1D5E')).toBe('3f2a9c1');
    expect(shortCommit('  3f2a9c1d5e\n')).toBe('3f2a9c1');
    expect(shortCommit('abc')).toBe('abc');
    expect(shortCommit('')).toBe('dev');
    expect(shortCommit('   ')).toBe('dev');
    expect(shortCommit(undefined)).toBe('dev');
  });
});
