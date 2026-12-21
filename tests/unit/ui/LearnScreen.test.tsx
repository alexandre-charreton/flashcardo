// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { ProgressEvent } from '../../../src/domain/events';
import { isLearned, projectProgress, scoreOf } from '../../../src/domain/progress';
import { seededRng } from '../../../src/domain/random';
import { DEFAULT_SETTINGS, type EngineSettings } from '../../../src/domain/settings';
import { correctKanaOption, kanaIdOf } from '../../support/kana-answers';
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

const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const log = (): EventLog => new EventLog(TEST_NOW - 10 * 24 * 3600_000);

function open(
  path: string,
  events: readonly ProgressEvent[] = [],
  settings: EngineSettings = DEFAULT_SETTINGS,
  writes: 'settle' | 'stall' = 'settle',
) {
  const progress = createMemoryProgressRepository(counterIds('device'), { events, settings });
  renderApp({
    path,
    progress: writes === 'stall' ? { ...progress, appendEvent: () => new Promise<void>(() => undefined) } : progress,
    repository: createMemoryRepository(() => new Date(TEST_NOW), makeSyntheticPack()),
    clock: fakeTimersClock,
    rng: seededRng(3),
  });
  return progress;
}

/** Clicks through every card; returns the glyphs shown. */
async function readCards(): Promise<string[]> {
  const seen: string[] = [];
  for (;;) {
    const glyph = await screen.findByTestId('card-glyph').catch(() => screen.findByTestId('card-written'));
    seen.push(glyph.textContent ?? '');
    const start = screen.queryByRole('button', { name: 'Start the checks' });
    if (start) {
      fireEvent.click(start);
      return seen;
    }
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
}

/** Answers every kana check (right unless `wrong` has the item); returns the item ids asked. */
async function answerChecks(wrong: ReadonlySet<string> = new Set()): Promise<string[]> {
  const asked: string[] = [];
  for (;;) {
    const region = await screen.findByRole('region', { name: 'Question' }).catch(() => null);
    if (!region) return asked;
    const format = region.dataset.format ?? '';
    const prompt = within(region).getByTestId('prompt').textContent ?? '';
    const options = within(within(region).getByRole('list', { name: 'Options' })).getAllByRole('button');
    const texts = options.map((o) => o.textContent ?? '');
    const itemId = kanaIdOf(format, prompt, texts);
    asked.push(itemId);
    const right = correctKanaOption(format, prompt, texts);
    if (wrong.has(itemId)) {
      fireEvent.click(options[(right + 1) % options.length] as HTMLElement);
      expect(screen.getByRole('status').textContent).toBe('Wrong: the answer is highlighted.');
      expect(options[right]?.dataset.result).toBe('answer');
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    } else {
      fireEvent.click(options[right] as HTMLElement);
      advance(1200);
    }
    if (screen.queryByRole('heading', { level: 1, name: 'Learning finished' })) return asked;
  }
}

describe('LearnScreen', () => {
  it('R48, R10: Learning shows the next unlearned items in Genki order, one card each', async () => {
    const l = log();
    l.learn('kana', ['kana:あ']);
    open('/learn/kana', l.events);
    expect(await screen.findByText('Card 1 of 5')).toBeDefined();
    expect(await readCards()).toEqual(['い', 'う', 'え', 'お', 'か']);
  });

  it('R48: with a start lesson set, Learning starts from that lesson', async () => {
    open('/learn/kanji', [], { ...DEFAULT_SETTINGS, learnFrom: { kanji: 4, lesson: null } });
    expect(await readCards()).toEqual(['田', '山', '川']);
  });

  it('R48: the checks ask every new item once plus 3 weak older items, untimed', async () => {
    const l = log();
    l.learn('kana', ['kana:か', 'kana:き', 'kana:く', 'kana:け']);
    l.practice('kana', 'quiz', [
      ['kana:き', 'correct'],
      ['kana:け', 'correct'],
      ['kana:け', 'correct'],
    ]);
    open('/learn/kana', l.events);
    await readCards();
    expect(screen.queryByRole('timer')).toBeNull();
    const asked = await answerChecks();
    expect(asked.sort()).toEqual(
      ['kana:あ', 'kana:い', 'kana:う', 'kana:え', 'kana:お', 'kana:か', 'kana:き', 'kana:く'].sort(),
    );
  });

  it('R48: a wrong check answer shows the correct one and changes no score', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    l.practice('kana', 'quiz', [['kana:か', 'correct']]);
    const progress = open('/learn/kana', l.events, { ...DEFAULT_SETTINGS, learnSize: 1 });
    await readCards();
    await answerChecks(new Set(['kana:か', 'kana:あ']));
    await screen.findByRole('heading', { level: 1, name: 'Learning finished' });
    expect(scoreOf(projectProgress(progress.stored()), 'kana:か')).toBe(1);
  });

  it('R43, R48: at the result screen the new items are learned with score 0', async () => {
    const progress = open('/learn/kana', [], { ...DEFAULT_SETTINGS, learnSize: 3 });
    await readCards();
    await answerChecks(new Set(['kana:い']));
    expect(await screen.findByText('You learned 3 new items.')).toBeDefined();
    // Writes are queued after the session start (recorder), so the store gets the event a few microtasks later.
    await vi.waitFor(() => {
      expect(progress.stored().filter((e) => e.kind === 'learned')).toHaveLength(1);
    });
    const learned = progress.stored().filter((e) => e.kind === 'learned');
    expect(learned[0]).toMatchObject({ itemIds: ['kana:あ', 'kana:い', 'kana:う'] });
    const after = projectProgress(progress.stored());
    for (const id of ['kana:あ', 'kana:い', 'kana:う']) {
      expect(isLearned(after, id)).toBe(true);
      expect(scoreOf(after, id)).toBe(0);
    }
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Home' }).getAttribute('href')).toBe('/');
    fireEvent.click(screen.getByRole('button', { name: 'Learn more' }));
    expect(await screen.findByText('Card 1 of 3')).toBeDefined();
    expect(await readCards()).toEqual(['え', 'お', 'か']);
  });

  it('R48: Learn more right after the result shows new items, even before the learned write has settled', async () => {
    open('/learn/kana', [], { ...DEFAULT_SETTINGS, learnSize: 3 }, 'stall');
    expect(await readCards()).toEqual(['あ', 'い', 'う']);
    await answerChecks();
    expect(await screen.findByText('You learned 3 new items.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Learn more' }));
    expect(await readCards()).toEqual(['え', 'お', 'か']);
  });

  it('R39: a reading that the session unlocks is recorded when the session ends, before any new pack can lock it', async () => {
    const l = log();
    l.learn('lesson', ['lesson:deck:1000']);
    l.learn(
      'kana',
      KANA_ITEMS.slice(0, -1).map((k) => k.id),
    );
    const progress = open('/learn/kana', l.events);
    await readCards();
    await answerChecks();
    await screen.findByRole('heading', { level: 1, name: 'Learning finished' });
    await waitFor(async () => {
      const unlocks = (await progress.listEvents()).filter((e) => e.kind === 'readingUnlocked');
      expect(unlocks.map((e) => e.readingIds)).toEqual([['reading:1-literacy-7']]);
    });
  });

  it('R48: leaving before the result screen learns nothing', async () => {
    const progress = open('/learn/kana');
    await readCards();
    await screen.findByRole('region', { name: 'Question' });
    cleanup();
    expect(progress.stored().some((e) => e.kind === 'learned')).toBe(false);
    expect(progress.stored().filter((e) => e.kind === 'sessionStarted')).toHaveLength(1);
  });

  it('R48: a category with everything learned shows a message instead of a session', async () => {
    const l = log();
    l.learn(
      'kana',
      KANA_ITEMS.map((k) => k.id),
    );
    open('/learn/kana', l.events);
    expect(await screen.findByText('You have learned every item in Kanas.')).toBeDefined();
  });

  it('R36: a Lessons card shows furigana only over kanji not learned in Kanjis', async () => {
    const l = log();
    l.learn('kanji', ['kanji:川']);
    l.learn('lesson', ['lesson:deck:1000', 'lesson:deck:1002']);
    open('/learn/lesson', l.events, { ...DEFAULT_SETTINGS, learnSize: 1 });
    const written = await screen.findByTestId('card-written');
    expect([...written.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['やま']);
  });

  it('R48: Learning needs a content pack for Kanjis and Lessons', async () => {
    const progress = createMemoryProgressRepository(counterIds('device'));
    renderApp({ path: '/learn/lesson', progress, clock: fakeTimersClock });
    expect(await screen.findByText('Import a content pack to study Lessons.')).toBeDefined();
  });
});
