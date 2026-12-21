// @vitest-environment jsdom
/** Grammar items in Learning, Revision and Quiz sessions (R30, R52.4; ADR-021 §2–§6). Synthetic pack only (R24). */
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerEvent, ProgressEvent } from '../../../src/domain/events';
import { isWord } from '../../../src/domain/items';
import { seededRng } from '../../../src/domain/random';
import { DEFAULT_SETTINGS } from '../../../src/domain/settings';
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
  vi.stubGlobal('jest', { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const PACK = makeSyntheticPack();
const PAGE = 'lesson:gr:4-grammar-1';
/** The cue of the fixture page each prompt text belongs to (a ruby shows its reading in the text). */
const CUE_OF_PROMPT: Readonly<Record<string, number>> = { みる: 0, たべる: 1, 書かく: 2, 'How many?': 0 };
const RIGHT: Readonly<Record<number, readonly string[]>> = {
  0: ['みてください。', 'ごらんください。'],
  1: ['たべてください。'],
  2: ['かいてください。'],
};

const log = (): EventLog => new EventLog(TEST_NOW - 10 * 24 * 3600_000);

function open(path: string, events: readonly ProgressEvent[]) {
  const progress = createMemoryProgressRepository(counterIds('device'), { events, settings: DEFAULT_SETTINGS });
  renderApp({
    path,
    repository: createMemoryRepository(() => new Date(TEST_NOW), PACK),
    progress,
    clock: fakeTimersClock,
    rng: seededRng(7),
  });
  return progress;
}

async function grammarQuestion() {
  const region = await screen.findByRole('region', { name: 'Question' });
  expect(region.dataset.format).toBe('grammar-cue');
  const prompt = within(region).getByTestId('prompt').textContent ?? '';
  const cue = CUE_OF_PROMPT[prompt];
  if (cue === undefined) throw new Error(`unknown cue prompt ${prompt}`);
  const options = within(within(region).getByRole('list', { name: 'Options' })).getAllByRole<HTMLButtonElement>(
    'button',
  );
  const texts = options.map((o) => (o.textContent ?? '').replace(/^\d/, ''));
  return { region, cue, options, texts };
}

const answers = async (progress: ReturnType<typeof open>): Promise<AnswerEvent[]> =>
  (await progress.listEvents()).filter((e): e is AnswerEvent => e.kind === 'answer');

describe('grammar in sessions', () => {
  it('R30: a grammar question shows its instruction, cue and authored options and accepts the right one', async () => {
    const l = log();
    l.learn('lesson', [PAGE]);
    const progress = open('/quiz/lesson', l.events);
    const { region, cue, options, texts } = await grammarQuestion();
    expect(within(region).getByTestId('instruction').textContent).toBe(
      'Ask politely, using the form Xてください.みるto look',
    );
    expect([...texts].sort()).toEqual(
      PACK.lessons
        .filter((i) => i.id === PAGE)
        .flatMap((i) => (i.subtype === 'grammar' ? (i.cues[cue]?.options ?? []) : []))
        .map((o) => o.map((n) => (typeof n === 'string' ? n : '')).join(''))
        .sort(),
    );
    const right = texts.findIndex((t) => (RIGHT[cue] ?? []).includes(t));
    fireEvent.click(options[right] as HTMLButtonElement);
    expect(screen.getByRole('status').textContent).toBe('Correct!');
    await waitFor(async () => {
      // The log's Learning session answered once already; the Quiz answer is the last one.
      expect((await answers(progress)).slice(-1).map((e) => [e.itemId, e.outcome, e.cue])).toEqual([
        [PAGE, 'correct', cue],
      ]);
    });
  });

  it('R30: a grammar question gets double the time (24 s at score 0 with the default settings)', async () => {
    const l = log();
    l.learn('lesson', [PAGE]);
    open('/quiz/lesson', l.events);
    await grammarQuestion();
    expect(screen.getByRole('timer', { name: 'Time left' }).textContent).toBe('24 s');
  });

  it('R30: the cue of the previous answer on the page, in an earlier session, is not asked', async () => {
    const first = log();
    first.learn('lesson', [PAGE]);
    open('/revise/lesson', first.events);
    const { cue } = await grammarQuestion();
    cleanup();
    // The same start, but the page was last answered on that cue: another cue is asked.
    const again = log();
    const learned = again.learn('lesson', [PAGE]);
    again.answer(learned, PAGE, 'correct', cue);
    open('/revise/lesson', again.events);
    expect((await grammarQuestion()).cue).not.toBe(cue);
  });

  it('R52, R48: a Learning session shows the grammar card, then an untimed check whose answer carries its cue', async () => {
    const l = log();
    // Every word is learned, so the next new items are the two grammar pages of lesson 4.
    l.learn(
      'lesson',
      PACK.lessons.filter(isWord).map((i) => i.id),
    );
    const progress = open('/learn/lesson', l.events);
    const card = await screen.findByRole('article', { name: 'Learn card' });
    expect(within(card).getByRole('heading', { level: 2 }).textContent).toBe('Xてください');
    expect(await within(card).findByRole('region', { name: 'Explanation' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const second = await screen.findByRole('article', { name: 'Learn card' });
    expect(within(second).getByRole('heading', { level: 2 }).textContent).toBe('Counting things');
    fireEvent.click(screen.getByRole('button', { name: 'Start the checks' }));
    // The checks mix the new pages with the weakest older words (R48.2): answer words until a grammar check comes.
    for (let n = 0; n < 10; n++) {
      const region = await screen.findByRole('region', { name: 'Question' });
      if (region.dataset.format === 'grammar-cue') break;
      fireEvent.click(within(region).getAllByRole('button')[0] as HTMLButtonElement);
      const next = screen.queryByRole('button', { name: 'Continue' });
      if (next) fireEvent.click(next);
      else
        act(() => {
          vi.advanceTimersByTime(1200);
        });
    }
    const { cue, options } = await grammarQuestion();
    expect(screen.queryByRole('timer')).toBeNull();
    fireEvent.click(options[0] as HTMLButtonElement);
    await waitFor(async () => {
      const grammar = (await answers(progress)).filter((e) => e.itemId.startsWith('lesson:gr:'));
      expect(grammar.map((e) => e.cue)).toEqual([cue]);
    });
  });
});
