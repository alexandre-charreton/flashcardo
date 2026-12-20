/** The theme choice in localStorage, applied as data-theme on <html> (ADR-014 §4, ADR-015 §5). */
import { parseTheme, type ThemeChoice, type ThemeStore } from '../ui/theme';

export const THEME_KEY = 'flashcardo.theme';

type ThemeWindow = Pick<Window, 'localStorage' | 'document'>;

function read(win: ThemeWindow): ThemeChoice {
  try {
    return parseTheme(win.localStorage.getItem(THEME_KEY));
  } catch {
    return 'system'; // Storage refused (privacy mode): the system theme.
  }
}

function apply(win: ThemeWindow, choice: ThemeChoice): void {
  const root = win.document.documentElement;
  if (choice === 'system') root.removeAttribute('data-theme');
  else root.dataset.theme = choice;
}

export function applyStoredTheme(win: ThemeWindow): void {
  apply(win, read(win));
}

export function localThemeStore(win: ThemeWindow): ThemeStore {
  let current = read(win);
  return {
    current: () => current,
    choose(choice) {
      current = choice;
      apply(win, choice);
      try {
        win.localStorage.setItem(THEME_KEY, choice);
      } catch {
        // Storage refused: the choice still holds for this page.
      }
    },
  };
}
