import { describe, expect, it } from 'vitest';
import { normalizeCwd, upperCaseDriveLetter } from '../../../tools/run-vitest';

describe('unit-test runner', () => {
  it('US-1.7.1: the unit-test runner starts Vitest from one canonical spelling of the working directory', () => {
    // Pure casing rule.
    expect(upperCaseDriveLetter('f:\\_DOCS\\_DEV\\Flashcardo')).toBe('F:\\_DOCS\\_DEV\\Flashcardo');
    expect(upperCaseDriveLetter('F:\\x')).toBe('F:\\x');
    expect(upperCaseDriveLetter('c:/a/b')).toBe('C:/a/b');
    expect(upperCaseDriveLetter('/home/user/f:x')).toBe('/home/user/f:x');
    // Non-Windows: unchanged, even if it looks like a drive path.
    expect(normalizeCwd('f:/not/checked', 'linux')).toBe('f:/not/checked');
    expect(normalizeCwd('/home/user/repo', 'darwin')).toBe('/home/user/repo');
    // Windows, on a path that exists: resolved and with an upper-case drive letter.
    const lower = process.cwd().replace(/^[A-Z]:/, (drive) => drive.toLowerCase());
    const normalized = normalizeCwd(lower, 'win32');
    expect(normalized).toMatch(/^([A-Z]:|\/)/);
    expect(normalized.toLowerCase()).toBe(normalizeCwd(process.cwd(), 'win32').toLowerCase());
    expect(normalizeCwd(lower, 'win32')).toBe(normalizeCwd(process.cwd(), 'win32'));
  });
});
