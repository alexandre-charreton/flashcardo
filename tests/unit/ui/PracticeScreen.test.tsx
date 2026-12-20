// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProgressEvent } from '../../../src/domain/events';
import { projectProgress, scoreOf } from '../../../src/domain/progress';
import { DEFAULT_SETTINGS, type EngineSettings } from '../../../src/domain/settings';
import { seededRng } from '../../../src/domain/random';
import { correctKanaOption, kanaIdOf } from '../../support/kana-answers';
import { EventLog } from '../../support/make-events';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';
import { createMemoryProgressRepository } from '../../support/memory-progress';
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
  // Testing Library drives fake timers in findBy/waitFor only when it sees a `jest` global.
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

/** A log that starts 10 days before the test's now. */
const log = (): EventLog => new EventLog(TEST_NOW - 10 * 24 * 3600_000);

/** `times` quiz sessions, each answering `itemId` with `outcome`. */
function quizzes(l: EventLog, itemId: string, times: number, outcome: 'correct' | 'wrong' = 'correct'): void {
  for (let i = 0; i < times; i++) l.practice('kana', 'quiz', [[itemId, outcome]]);
}

function open(
  path: string,
  events: readonly ProgressEvent[],
  settings: EngineSettings = DEFAULT_SETTINGS,
  writes: 'settle' | 'stall' = 'settle',
) {
  const progress = createMemoryProgressRepository(counterIds('device'), { events, settings });
  const stalled = { ...progress, appendEvent: () => new Promise<void>(() => undefined) };
  renderApp({ path, progress: writes === 'stall' ? stalled : progress, clock: fakeTimersClock, rng: seededRng(7) });
  return progress;
}

interface Shown {
  readonly format: string;
  readonly prompt: string;
  readonly options: HTMLButtonElement[];
  readonly right: number;
  readonly itemId: string;
}

async function shown(): Promise<Shown> {
  const region = await screen.findByRole('region', { name: 'Question' });
  const format = region.dataset.format ?? '';
  const prompt = within(region).getByTestId('prompt').textContent ?? '';
  const options = within(within(region).getByRole('list', { name: 'Options' })).getAllByRole<HTMLButtonElement>(
    'button',
  );
  const texts = options.map((o) => o.textContent ?? '');
  return {
    format,
    prompt,
    options,
    right: correctKanaOption(format, prompt, texts),
    itemId: kanaIdOf(format, prompt, texts),
  };
}

async function answer(correct: boolean): Promise<string> {
  const q = await shown();
  const index = correct ? q.right : (q.right + 1) % q.options.length;
  fireEvent.click(q.options[index] as HTMLButtonElement);
  if (correct) advance(1200);
  else fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  return q.itemId;
}

const answers = (events: readonly ProgressEvent[]) => events.filter((e) => e.kind === 'answer');
const result = async () => screen.findByRole('list', { name: 'Answers' });

describe('PracticeScreen', () => {
  it('R11, R17: a Revision asks only learned items below 10 and stores each answer', async () => {
    const l = log();
    l.learn('kana', ['kana:あ', 'kana:い', 'kana:う']);
    quizzes(l, 'kana:あ', 10);
    quizzes(l, 'kana:い', 4);
    const progress = open('/revise/kana', l.events);
    expect(await screen.findByText('Question 1 of 2')).toBeDefined();
    const asked = [await answer(true), await answer(false)];
    expect(asked.sort()).toEqual(['kana:い', 'kana:う']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Revision finished' })).toBeDefined();
    const stored = answers(progress.stored()).slice(-2);
    expect(stored.map((e) => e.itemId).sort()).toEqual(['kana:い', 'kana:う']);
    const session = progress.stored().find((e) => e.kind === 'sessionStarted' && e.sessionId === stored[0]?.sessionId);
    expect(session).toMatchObject({ category: 'kana', mode: 'revise' });
  });

  it('R12, R14: a Quiz correct answer adds 1 point on the result screen', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    open('/quiz/kana', l.events);
    await answer(true);
    const list = await result();
    expect(screen.getByText('1 of 1 correct')).toBeDefined();
    expect(within(list).getByText('Correct')).toBeDefined();
    expect(within(list).getByText('Score 0 → 1')).toBeDefined();
  });

  it('R14: a Quiz wrong answer removes 2 points', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    quizzes(l, 'kana:か', 3);
    const progress = open('/quiz/kana', l.events);
    await answer(false);
    const list = await result();
    expect(within(list).getByText('Wrong')).toBeDefined();
    expect(within(list).getByText('Score 3 → 1')).toBeDefined();
    expect(scoreOf(projectProgress(progress.stored()), 'kana:か')).toBe(1);
  });

  it('R15: a Quiz time-out counts as wrong (−2) and is stored as a time-out', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    quizzes(l, 'kana:か', 2);
    const progress = open('/quiz/kana', l.events);
    await shown();
    advance(12_000 - 0.8 * 2 * 1000);
    expect(screen.getByRole('status').textContent).toBe('Time is up: the answer is highlighted.');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    const list = await result();
    expect(within(list).getByText('Time out')).toBeDefined();
    expect(within(list).getByText('Score 2 → 0')).toBeDefined();
    expect(answers(progress.stored()).at(-1)).toMatchObject({ itemId: 'kana:か', outcome: 'timeout' });
  });

  it('R13: a Revision answer, right, wrong or timed out, changes no score', async () => {
    const l = log();
    l.learn('kana', ['kana:か', 'kana:さ', 'kana:た']);
    quizzes(l, 'kana:か', 3);
    quizzes(l, 'kana:さ', 3);
    quizzes(l, 'kana:た', 3);
    const progress = open('/revise/kana', l.events);
    await answer(true);
    await answer(false);
    await shown();
    advance(12_000);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await result();
    expect(screen.getByText('Revision does not change scores.')).toBeDefined();
    const after = projectProgress(progress.stored());
    expect(['kana:か', 'kana:さ', 'kana:た'].map((id) => scoreOf(after, id))).toEqual([3, 3, 3]);
    expect(
      answers(progress.stored())
        .slice(-3)
        .map((e) => e.outcome),
    ).toEqual(['correct', 'wrong', 'timeout']);
  });

  it('R18, R44: a known item asked in a recent session of the category is not asked again', async () => {
    const l = log();
    l.learn('kana', ['kana:か', 'kana:さ']);
    quizzes(l, 'kana:か', 8);
    open('/quiz/kana', l.events);
    expect(await screen.findByText('Question 1 of 1')).toBeDefined();
    expect(await answer(true)).toBe('kana:さ');
  });

  it('R44: answers given before "End session" are kept and the result lists them', async () => {
    const l = log();
    l.learn('kana', ['kana:か', 'kana:さ', 'kana:た']);
    const progress = open('/quiz/kana', l.events);
    const first = await answer(false);
    await shown();
    fireEvent.click(screen.getByRole('button', { name: 'End session' }));
    const list = await result();
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByText('0 of 1 correct')).toBeDefined();
    expect(answers(progress.stored()).at(-1)).toMatchObject({ itemId: first, outcome: 'wrong' });
  });

  it('R45: a category with nothing learned shows a message instead of a session', async () => {
    open('/quiz/kana', []);
    expect(await screen.findByText('Learn some items first.')).toBeDefined();
    expect(screen.queryByRole('region', { name: 'Question' })).toBeNull();
    cleanup();
    const l = log();
    l.learn('kana', ['kana:か']);
    quizzes(l, 'kana:か', 10);
    open('/revise/kana', l.events);
    expect(
      await screen.findByText('Nothing to revise right now: every learned item is perfect or resting.'),
    ).toBeDefined();
    cleanup();
    open('/quiz/kana', l.events);
    expect(await screen.findByText('Nothing to quiz right now: every learned item is resting.')).toBeDefined();
  });

  it('R46: a session asks the configured number of questions', async () => {
    const l = log();
    l.learn('kana', ['kana:か', 'kana:き', 'kana:く', 'kana:け', 'kana:こ', 'kana:さ', 'kana:し', 'kana:す']);
    open('/quiz/kana', l.events, { ...DEFAULT_SETTINGS, quizSize: 5 });
    expect(await screen.findByText('Question 1 of 5')).toBeDefined();
    for (let i = 0; i < 5; i++) await answer(true);
    expect(within(await result()).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('5 of 5 correct')).toBeDefined();
  });

  it('R23, R47: the timer of a question is 12 s at score 0 and shorter at a higher score', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    open('/quiz/kana', l.events);
    await shown();
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('12 s');
    cleanup();
    const m = log();
    m.learn('kana', ['kana:か']);
    quizzes(m, 'kana:か', 5);
    open('/quiz/kana', m.events);
    await shown();
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('8 s');
  });

  it('R45: Again starts a new session that knows the answers just given', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    open('/quiz/kana', l.events);
    await answer(true);
    await result();
    fireEvent.click(screen.getByRole('button', { name: 'Again' }));
    await answer(true);
    expect(within(await result()).getByText('Score 1 → 2')).toBeDefined();
  });

  it('R45: Again right after the result knows the answers just given, even before their writes have settled', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    open('/quiz/kana', l.events, DEFAULT_SETTINGS, 'stall');
    await answer(true);
    await result();
    fireEvent.click(screen.getByRole('button', { name: 'Again' }));
    await answer(true);
    expect(within(await result()).getByText('Score 1 → 2')).toBeDefined();
  });

  it('R45: a pool whose items can make no question shows a message, not an empty result', async () => {
    const pack = makeSyntheticPack();
    const kanji = pack.kanji.slice(0, 1);
    const l = log();
    l.learn(
      'kanji',
      kanji.map((k) => k.id),
    );
    const progress = createMemoryProgressRepository(counterIds('device'), { events: l.events });
    renderApp({
      path: '/quiz/kanji',
      progress,
      repository: createMemoryRepository(() => new Date(TEST_NOW), makeSyntheticPack({ kanji })),
      clock: fakeTimersClock,
      rng: seededRng(7),
    });
    expect(
      await screen.findByText('No question can be made yet: Kanjis needs more items to give wrong answers.'),
    ).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Quiz finished' })).toBeNull();
    expect(progress.stored().filter((e) => e.kind === 'sessionStarted' && e.mode === 'quiz')).toHaveLength(0);
  });

  it('R44: when the session start cannot be stored, an alert says the progress could not be saved', async () => {
    const l = log();
    l.learn('kana', ['kana:か']);
    const progress = createMemoryProgressRepository(counterIds('device'), { events: l.events });
    renderApp({
      path: '/quiz/kana',
      progress: { ...progress, appendEvent: () => Promise.reject(new Error('disk full')) },
      clock: fakeTimersClock,
      rng: seededRng(7),
    });
    expect((await screen.findByRole('alert')).textContent).toBe('Your progress could not be saved: disk full');
  });

  it('R12: the study screens only exist for Kanas, Kanjis and Lessons, and need a pack for the last two', async () => {
    open('/quiz/reading', []);
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeDefined();
    cleanup();
    open('/revise/kanji', []);
    expect(await screen.findByText('Import a content pack to study Kanjis.')).toBeDefined();
  });
});
