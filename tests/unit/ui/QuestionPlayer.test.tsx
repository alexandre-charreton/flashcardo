// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerOutcome } from '../../../src/domain/score';
import { QuestionPlayer } from '../../../src/ui/study/QuestionPlayer';
import {
  KANA_QUESTION,
  kanji,
  meaning,
  question,
  reading,
  rich,
  romaji,
  word,
  YAMAKAWA,
  kana,
} from '../../support/questions';
import { fakeTimersClock } from '../../support/study-services';

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'Date', 'performance'],
  });
  vi.setSystemTime(Date.parse('2026-12-20T09:00:00.000Z'));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function play(
  q = KANA_QUESTION,
  allowedMs: number | null = 8000,
  isKanjiLearned: (k: string) => boolean = () => false,
) {
  const answered: AnswerOutcome[] = [];
  const onNext = vi.fn();
  render(
    <QuestionPlayer
      question={q}
      allowedMs={allowedMs}
      clock={fakeTimersClock}
      isKanjiLearned={isKanjiLearned}
      onAnswered={(o) => answered.push(o)}
      onNext={onNext}
    />,
  );
  return { answered, onNext };
}

const options = (): HTMLButtonElement[] => within(screen.getByRole('list', { name: 'Options' })).getAllByRole('button');
const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
const timer = (): HTMLElement => screen.getByRole('timer', { name: 'Time left' });

describe('QuestionPlayer', () => {
  it('R19, R20, R21: each format shows its instruction, prompt and four options', () => {
    play(
      question('kanji-to-meaning', kanji('山'), [
        meaning('mountain'),
        meaning('river'),
        meaning('field'),
        meaning('tree'),
      ]),
    );
    expect(screen.getByText('What does this kanji mean?')).toBeDefined();
    expect(screen.getByRole('region', { name: 'Question' }).dataset.format).toBe('kanji-to-meaning');
    expect(screen.getByTestId('prompt').textContent).toBe('山');
    expect(options().map((b) => b.textContent)).toEqual(['mountain', 'river', 'field', 'tree']);
  });

  it('R25: kana questions show the kana or the rōmaji, in both directions', () => {
    play();
    expect(screen.getByTestId('prompt').textContent).toBe('か');
    expect(options().map((b) => b.textContent)).toEqual(['ka', 'sa', 'ta', 'na']);
    cleanup();
    play(question('romaji-to-kana', romaji('ka'), [kana('か'), kana('さ'), kana('た'), kana('な')]));
    expect(screen.getByTestId('prompt').textContent).toBe('ka');
    expect(options().map((b) => b.textContent)).toEqual(['か', 'さ', 'た', 'な']);
  });

  it('R27: a kanji → reading question shows hiragana options', () => {
    play(question('kanji-to-reading', kanji('山'), [reading('さん'), reading('かわ'), reading('た'), reading('き')]));
    expect(options().map((b) => b.querySelector('[lang="ja"]')?.textContent)).toEqual(['さん', 'かわ', 'た', 'き']);
  });

  it('R34: hints are shown with the prompt and never inside an option', () => {
    play(
      question(
        'meaning-to-word',
        meaning('here is ～'),
        [word([{ text: '～をどうぞ', kanji: [] }]), word([{ text: 'はい', kanji: [] }])],
        {
          hints: ['+ noun'],
        },
      ),
    );
    expect(screen.getByText('Hint: + noun')).toBeDefined();
    for (const b of options()) expect(b.textContent).not.toContain('+ noun');
  });

  it('R36, R37: a word prompt shows furigana over unlearned kanji, and none in a written form → reading question', () => {
    play(question('word-to-meaning', word(YAMAKAWA), [meaning('a'), meaning('b')]), 8000, (k) => k === '川');
    expect([...screen.getByTestId('prompt').querySelectorAll('rt')].map((r) => r.textContent)).toEqual(['やま']);
    cleanup();
    play(question('written-to-reading', word(YAMAKAWA, false), [reading('やまかわ'), reading('かわやま')]));
    expect(screen.getByTestId('prompt').querySelectorAll('rt')).toHaveLength(0);
  });

  it('R22: the bar starts green and full, turns yellow, orange then red, and shows the seconds left rounded up', () => {
    play(KANA_QUESTION, 8000);
    const fill = (): string => (timer().querySelector('[data-testid="timer-fill"]') as HTMLElement).style.width;
    expect(timer().dataset.colour).toBe('green');
    expect(fill()).toBe('100%');
    expect(timer().textContent).toBe('8 s');
    advance(2016);
    expect(timer().dataset.colour).toBe('yellow');
    expect(timer().textContent).toBe('6 s');
    advance(2000);
    expect(timer().dataset.colour).toBe('orange');
    advance(2000);
    expect(timer().dataset.colour).toBe('red');
    expect(timer().textContent).toBe('2 s');
    expect(parseFloat(fill())).toBeLessThan(25);
  });

  it('R23: the bar shows the time it is given', () => {
    play(KANA_QUESTION, 12000);
    expect(timer().textContent).toBe('12 s');
  });

  it('R48: an untimed question has no timer bar', () => {
    play(KANA_QUESTION, null);
    expect(screen.queryByRole('timer')).toBeNull();
    advance(60_000);
    expect(options().every((b) => !b.disabled)).toBe(true);
  });

  it('R47: a correct answer is marked and the next question comes after 1.2 s', () => {
    const { answered, onNext } = play();
    fireEvent.click(options()[0] as HTMLButtonElement);
    expect(answered).toEqual(['correct']);
    expect(options()[0]?.dataset.result).toBe('correct');
    expect(options().every((b) => b.disabled)).toBe(true);
    expect(screen.getByRole('status').textContent).toBe('Correct!');
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    advance(1199);
    expect(onNext).not.toHaveBeenCalled();
    advance(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('R47: a wrong answer marks the choice wrong, highlights the correct option and waits for Continue', () => {
    const { answered, onNext } = play();
    fireEvent.click(options()[2] as HTMLButtonElement);
    expect(answered).toEqual(['wrong']);
    expect(options().map((b) => b.dataset.result ?? '')).toEqual(['answer', '', 'wrong', '']);
    expect(screen.getByRole('status').textContent).toBe('Wrong: the answer is highlighted.');
    advance(60_000);
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('R30: a grammar cue shows its prompt and options as rich text, and a wrong answer highlights every right option', () => {
    const cue = question(
      'grammar-cue',
      rich('これは', { t: 'b', c: ['ねこ'] }, 'です'),
      [rich('みます'), rich('みるます'), rich('ごらんになります'), rich('みいます')],
      { correctIndexes: [0, 2], cue: 1 },
    );
    const { answered } = play(cue);
    expect(screen.getByTestId('prompt').textContent).toBe('これはねこです');
    expect(screen.getByTestId('prompt').querySelector('b')?.textContent).toBe('ねこ');
    expect(options().map((b) => b.textContent?.replace(/^\d/, ''))).toEqual([
      'みます',
      'みるます',
      'ごらんになります',
      'みいます',
    ]);
    fireEvent.click(options()[1] as HTMLButtonElement);
    expect(answered).toEqual(['wrong']);
    expect(options().map((b) => b.dataset.result ?? '')).toEqual(['answer', 'wrong', 'answer', '']);
  });

  it('R30: a grammar question shows its page instruction, with tables and pictures, above the cue', () => {
    const cue = {
      ...question(
        'grammar-cue',
        rich({ t: 'img', file: 'cat.png', alt: 'a cat' }, ' ねこ'),
        [rich('ねこです'), rich('いぬです')],
        {
          instruction: ['Choose the polite form.', { t: 'table', c: [{ t: 'tr', c: [{ t: 'td', c: ['みる'] }] }] }],
        },
      ),
      images: { 'cat.png': 'data:image/png;base64,AAAA' },
    };
    play(cue);
    const region = screen.getByRole('region', { name: 'Question' });
    const instruction = within(region).getByTestId('instruction');
    expect(instruction.textContent).toBe('Choose the polite form.みる');
    expect(within(instruction).getByRole('table')).toBeDefined();
    expect(within(region).queryByText('Choose the right answer.')).toBeNull();
    // The instruction comes before the cue.
    expect(
      instruction.compareDocumentPosition(screen.getByTestId('prompt')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole('img', { name: 'a cat' }).getAttribute('src')).toBe('data:image/png;base64,AAAA');
    cleanup();
    // A page without an instruction shows the general one.
    play(question('grammar-cue', rich('みる'), [rich('みます'), rich('みるます')]));
    expect(screen.getByText('Choose the right answer.')).toBeDefined();
  });

  it('R30: choosing the second right option of a grammar cue is a correct answer', () => {
    const cue = question('grammar-cue', rich('みる'), [rich('みます'), rich('みるます'), rich('ごらんになります')], {
      correctIndexes: [0, 2],
    });
    const { answered } = play(cue);
    fireEvent.click(options()[2] as HTMLButtonElement);
    expect(answered).toEqual(['correct']);
    // The other right option is shown too: the feedback marks every right one.
    expect(options().map((b) => b.dataset.result ?? '')).toEqual(['answer', '', 'correct']);
  });

  it('R47: a time-out highlights the correct option and waits for Continue', () => {
    const { answered, onNext } = play(KANA_QUESTION, 8000);
    advance(7999);
    expect(answered).toEqual([]);
    advance(1);
    expect(answered).toEqual(['timeout']);
    expect(options().map((b) => b.dataset.result ?? '')).toEqual(['answer', '', '', '']);
    expect(screen.getByRole('status').textContent).toBe('Time is up: the answer is highlighted.');
    advance(60_000);
    expect(onNext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('R47: an answer stops the timer, and the time-out never fires after it', () => {
    const { answered } = play(KANA_QUESTION, 8000);
    advance(3000);
    fireEvent.click(options()[1] as HTMLButtonElement);
    const label = timer().textContent;
    advance(10_000);
    expect(answered).toEqual(['wrong']);
    expect(timer().textContent).toBe(label);
    fireEvent.click(options()[0] as HTMLButtonElement);
    expect(answered).toEqual(['wrong']);
  });

  it('R47: keys 1–4 answer and Enter continues', () => {
    const { answered, onNext } = play();
    fireEvent.keyDown(document, { key: '4' });
    expect(answered).toEqual(['wrong']);
    fireEvent.keyDown(document, { key: '1' });
    expect(answered).toEqual(['wrong']);
    fireEvent.keyDown(document, { key: 'Enter' });
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
