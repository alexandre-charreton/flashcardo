// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProgressRepository } from '../../../src/data/progressRepository';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
import { seededRng } from '../../../src/domain/random';
import { createFakeSync } from '../../support/fake-sync';
import { correctKanaOption } from '../../support/kana-answers';
import { EventLog } from '../../support/make-events';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';
import { counterIds, fakeTimersClock, TEST_NOW } from '../../support/study-services';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'Date',
      'performance',
    ],
  });
  vi.setSystemTime(TEST_NOW);
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** One log of what happened, in order: each stored event kind and each sync request. */
function recorded(initial: { events?: EventLog['events'] } = {}) {
  const log: string[] = [];
  const inner = createMemoryProgressRepository(counterIds('device'), { events: initial.events ?? [] });
  const progress: ProgressRepository = {
    ...inner,
    async appendEvent(event) {
      await Promise.resolve();
      log.push(`stored ${event.kind}`);
      await inner.appendEvent(event);
    },
    async saveSettings(settings, savedAt) {
      await inner.saveSettings(settings, savedAt);
      log.push('stored settings');
    },
  };
  const sync = createFakeSync({ state: 'ok', lastSyncedAt: TEST_NOW, note: null });
  const request = sync.requestSync.bind(sync);
  sync.requestSync = () => {
    log.push('requestSync');
    request();
  };
  return { log, progress, sync };
}

describe('sync triggers', () => {
  it('D3: the end of a Quiz or a Learning session asks for a sync after its writes settle', async () => {
    const quiz = new EventLog(TEST_NOW - 10 * 24 * 3_600_000);
    quiz.learn('kana', ['kana:か']);
    const q = recorded({ events: quiz.events });
    renderApp({ path: '/quiz/kana', progress: q.progress, sync: q.sync, clock: fakeTimersClock, rng: seededRng(7) });
    await screen.findByRole('region', { name: 'Question' });
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    await screen.findByRole('heading', { name: 'Quiz finished' });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(q.log).toEqual(['stored sessionStarted', 'requestSync']);
    cleanup();

    const l = recorded();
    const progress = { ...l.progress, getSettings: () => Promise.resolve({ ...DEFAULT_SETTINGS, learnSize: 1 }) };
    renderApp({ path: '/learn/kana', progress, sync: l.sync, clock: fakeTimersClock, rng: seededRng(3) });
    fireEvent.click(await screen.findByRole('button', { name: 'Start the checks' }));
    const region = await screen.findByRole('region', { name: 'Question' });
    const options = within(region).getAllByRole('button');
    const right = correctKanaOption(
      region.dataset.format ?? '',
      within(region).getByTestId('prompt').textContent ?? '',
      options.map((o) => o.textContent ?? ''),
    );
    fireEvent.click(options[right] as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    await screen.findByRole('heading', { name: 'Learning finished' });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(l.log).toEqual(['stored sessionStarted', 'stored answer', 'stored learned', 'requestSync']);
  });

  it('R24: a successful import asks for a sync', async () => {
    vi.useRealTimers();
    const sync = createFakeSync({ state: 'ok', lastSyncedAt: TEST_NOW, note: null });
    renderApp({ path: '/import', sync, repository: createMemoryRepository(() => new Date(TEST_NOW)) });
    const file = new File([JSON.stringify(makeSyntheticPack())], 'content-pack.json', { type: 'application/json' });
    fireEvent.change(await screen.findByLabelText('Content pack file'), { target: { files: [file] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    expect((await screen.findByRole('status')).textContent).toBe('Content pack imported.');
    expect(sync.calls).toEqual(['requestSync']);
  });

  it('R46: saving settings asks for a sync', async () => {
    vi.useRealTimers();
    const s = recorded();
    renderApp({ path: '/settings', progress: s.progress, sync: s.sync });
    fireEvent.click(await screen.findByRole('button', { name: 'Save settings' }));
    await screen.findByText('Settings saved.');
    expect(s.log).toEqual(['stored settings', 'requestSync']);
  });

  it('R46: settings pulled by a sync show in the open Settings form, unless it has unsaved edits', async () => {
    vi.useRealTimers();
    const s = recorded();
    renderApp({ path: '/settings', progress: s.progress, sync: s.sync });
    const quiz = await screen.findByLabelText<HTMLInputElement>('Questions per Quiz session');
    expect(quiz.value).toBe(String(DEFAULT_SETTINGS.quizSize));
    // Another device's newer settings arrive through a sync.
    await s.progress.saveSettings({ ...DEFAULT_SETTINGS, quizSize: 30 }, TEST_NOW + 1);
    act(() => {
      s.sync.bump();
    });
    await vi.waitFor(() => {
      expect(quiz.value).toBe('30');
    });
    // An edit in progress is kept when the next sync brings other settings.
    fireEvent.change(quiz, { target: { value: '25' } });
    await s.progress.saveSettings({ ...DEFAULT_SETTINGS, quizSize: 40 }, TEST_NOW + 2);
    act(() => {
      s.sync.bump();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(quiz.value).toBe('25');
  });
});
