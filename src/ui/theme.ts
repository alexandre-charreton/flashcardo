/** Theme choice (ADR-014 §4, ADR-015 §5). The store that keeps it is injected (src/app/theme.ts in the app). */
export type ThemeChoice = 'system' | 'light' | 'dark';

export interface ThemeStore {
  current(): ThemeChoice;
  /** Applies the choice to the page at once and keeps it for the next start. */
  choose(choice: ThemeChoice): void;
}

export function parseTheme(value: string | null): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'system';
}
