// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { applyStoredTheme, localThemeStore, THEME_KEY } from '../../../src/app/theme';
import { parseTheme } from '../../../src/ui/theme';

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('theme', () => {
  it('Phase 4: parseTheme reads light and dark, and anything else as system', () => {
    expect(parseTheme('light')).toBe('light');
    expect(parseTheme('dark')).toBe('dark');
    expect(parseTheme('system')).toBe('system');
    expect(parseTheme(null)).toBe('system');
    expect(parseTheme('blue')).toBe('system');
  });

  it('Phase 4: choosing dark stores it and sets data-theme; system removes it', () => {
    const store = localThemeStore(window);
    expect(store.current()).toBe('system');
    store.choose('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(store.current()).toBe('dark');
    store.choose('system');
    expect(localStorage.getItem(THEME_KEY)).toBe('system');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('Phase 4: the stored theme is applied at start-up', () => {
    localStorage.setItem(THEME_KEY, 'light');
    applyStoredTheme(window);
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('Phase 4: a browser that refuses storage still gets the chosen theme on the page', () => {
    const refusing = {
      document,
      localStorage: {
        getItem: (): string | null => {
          throw new Error('denied');
        },
        setItem: (): void => {
          throw new Error('denied');
        },
      } as unknown as Storage,
    };
    const store = localThemeStore(refusing);
    expect(store.current()).toBe('system');
    store.choose('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(() => applyStoredTheme(refusing)).not.toThrow();
  });
});
