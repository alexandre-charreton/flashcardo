// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { settingsFromForm } from '../../../src/ui/SettingsScreen';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds, fixedClock, memoryThemeStore } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const open = (progress = createMemoryProgressRepository(counterIds()), theme = memoryThemeStore()) => {
  renderApp({ path: '/settings', progress, theme });
  return { progress, theme };
};

const type = (label: string, value: string): void => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const save = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Save settings' }));
};
const input = (label: string): HTMLInputElement => screen.getByLabelText(label);

describe('SettingsScreen', () => {
  it('R46: saved settings carry the time of the save, so the newest save wins in sync', async () => {
    const progress = createMemoryProgressRepository(counterIds());
    const clock = fixedClock(1_700_000_000_000);
    renderApp({ path: '/settings', progress, clock });
    await screen.findByLabelText('New items per Learning session');
    type('New items per Learning session', '7');
    save();
    expect(await screen.findByText('Settings saved.')).toBeDefined();
    expect(await progress.getSettingsRecord()).toMatchObject({
      settings: { learnSize: 7 },
      savedAt: 1_700_000_000_000,
    });
  });

  it('R46: the session sizes are saved and shown again on the next visit', async () => {
    const { progress } = open();
    expect((await screen.findByLabelText<HTMLInputElement>('New items per Learning session')).value).toBe('5');
    expect(input('Questions per Revision session').value).toBe('15');
    expect(input('Questions per Quiz session').value).toBe('20');
    type('New items per Learning session', '8');
    type('Questions per Revision session', '30');
    type('Questions per Quiz session', '10');
    save();
    expect(await screen.findByText('Settings saved.')).toBeDefined();
    expect(await progress.getSettings()).toMatchObject({ learnSize: 8, reviseSize: 30, quizSize: 10 });
    cleanup();
    open(progress);
    expect((await screen.findByLabelText<HTMLInputElement>('New items per Learning session')).value).toBe('8');
    expect(input('Questions per Quiz session').value).toBe('10');
  });

  it('R46: a Learning size of 21 is refused with the limit shown, and nothing is saved', async () => {
    const { progress } = open();
    await screen.findByLabelText('New items per Learning session');
    type('New items per Learning session', '21');
    save();
    const field = input('New items per Learning session');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    const describedBy = field.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe(
      'Learning size must be a whole number from 1 to 20.',
    );
    expect(screen.queryByText('Settings saved.')).toBeNull();
    expect(await progress.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('R47: T0 and T10 are saved; T10 longer than T0 is refused', async () => {
    const { progress } = open();
    await screen.findByLabelText('Seconds at score 0');
    type('Seconds at score 0', '6');
    type('Seconds at score 10', '9');
    save();
    expect(await screen.findByText('The time at score 10 cannot be longer than the time at score 0.')).toBeDefined();
    expect(await progress.getSettings()).toEqual(DEFAULT_SETTINGS);
    type('Seconds at score 0', '20');
    save();
    expect(await screen.findByText('Settings saved.')).toBeDefined();
    expect(await progress.getSettings()).toMatchObject({ t0Seconds: 20, t10Seconds: 9 });
    expect(input('Seconds at score 10').getAttribute('aria-invalid')).toBeNull();
  });

  it('R48: the Kanjis and Lessons start lessons are saved; "From the start" stores none', async () => {
    const { progress } = open();
    const kanji = await screen.findByLabelText<HTMLSelectElement>('Kanjis: learn from');
    expect([...kanji.options].map((o) => o.text)).toEqual([
      'From the start',
      ...Array.from({ length: 21 }, (_, i) => `Lesson ${i + 3}`),
    ]);
    const lesson = screen.getByLabelText<HTMLSelectElement>('Lessons: learn from');
    expect(lesson.options).toHaveLength(25);
    expect(lesson.options[1]?.text).toBe('Lesson 0');
    fireEvent.change(kanji, { target: { value: '5' } });
    fireEvent.change(lesson, { target: { value: '0' } });
    save();
    expect(await screen.findByText('Settings saved.')).toBeDefined();
    expect((await progress.getSettings()).learnFrom).toEqual({ kanji: 5, lesson: 0 });
    fireEvent.change(kanji, { target: { value: '' } });
    save();
    await screen.findByText('Settings saved.');
    expect((await progress.getSettings()).learnFrom).toEqual({ kanji: null, lesson: 0 });
  });

  it('R46, R47: Restore defaults fills the form with the defaults, and saving stores them', async () => {
    const progress = createMemoryProgressRepository(counterIds(), {
      settings: { ...DEFAULT_SETTINGS, quizSize: 40, learnFrom: { kanji: 7, lesson: null } },
    });
    open(progress);
    expect((await screen.findByLabelText<HTMLInputElement>('Questions per Quiz session')).value).toBe('40');
    fireEvent.click(screen.getByRole('button', { name: 'Restore defaults' }));
    expect(input('Questions per Quiz session').value).toBe('20');
    expect(screen.getByLabelText<HTMLSelectElement>('Kanjis: learn from').value).toBe('');
    expect(await progress.getSettings()).toMatchObject({ quizSize: 40 });
    save();
    await screen.findByText('Settings saved.');
    expect(await progress.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('Phase 4: choosing Dark sets the dark theme at once and keeps it', async () => {
    const { theme } = open(undefined, memoryThemeStore('light'));
    const group = await screen.findByRole('radiogroup', { name: 'Theme' });
    expect(within(group).getByLabelText<HTMLInputElement>('Light').checked).toBe(true);
    fireEvent.click(within(group).getByLabelText('Dark'));
    expect(theme.chosen).toEqual(['dark']);
    expect(within(group).getByLabelText<HTMLInputElement>('Dark').checked).toBe(true);
  });

  it('R46: empty or non-numeric fields are refused', () => {
    const form = {
      learnSize: '',
      reviseSize: 'ten',
      quizSize: '20',
      t0Seconds: '12',
      t10Seconds: '4',
      learnFromKanji: '',
      learnFromLesson: '3',
    };
    const settings = settingsFromForm(form);
    expect(settings.learnSize).toBeNaN();
    expect(settings.reviseSize).toBeNaN();
    expect(settings.learnFrom).toEqual({ kanji: null, lesson: 3 });
  });

  it('Phase 4: the header links to Settings', async () => {
    renderApp({ path: '/' });
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe('/settings');
  });
});
