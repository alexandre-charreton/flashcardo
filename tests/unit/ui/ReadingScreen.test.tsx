// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ReadingEntry } from '../../../src/content/schema';
import type { ProgressEvent } from '../../../src/domain/events';
import { createFakeSync } from '../../support/fake-sync';
import { makeSyntheticPack, SYNTHETIC_PNG } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';
import { counterIds, fixedClock } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const FIRST = 'reading:1-literacy-7';
const SECOND = 'reading:3-literacy-10';
const UNLOCKED: ProgressEvent = {
  id: 'u-1',
  ts: 1,
  device: 'pc',
  kind: 'readingUnlocked',
  readingIds: [FIRST, SECOND],
};

function openReading(id: string, options: { events?: readonly ProgressEvent[]; readings?: ReadingEntry[] } = {}) {
  const pack = makeSyntheticPack(options.readings ? { readings: options.readings } : undefined);
  const progress = createMemoryProgressRepository(counterIds('device'), { events: options.events ?? [UNLOCKED] });
  const sync = createFakeSync();
  const app = renderApp({
    path: `/reading/${encodeURIComponent(id)}`,
    repository: createMemoryRepository(() => new Date('2026-12-20T09:00:00.000Z'), pack),
    progress,
    sync,
    clock: fixedClock(5000),
  });
  const attempts = () => progress.stored().filter((e) => e.kind === 'readingAttempt');
  return { ...app, progress, sync, attempts };
}

const field = (n: number): HTMLInputElement | HTMLTextAreaElement => {
  const element = screen.getByLabelText(`Answer ${String(n)}`);
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) throw new Error('no field');
  return element;
};
const type = (n: number, text: string): void => {
  fireEvent.change(field(n), { target: { value: text } });
};
const check = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Check answers' }));
};

describe('ReadingScreen', () => {
  it('R38: the reading shows the passage with its furigana, the glossary, the questions and the pictures', async () => {
    const { container } = openReading(SECOND);
    expect(await screen.findByRole('heading', { level: 1, name: 'A synthetic walk by the river' })).toBeTruthy();
    expect(screen.getByText(/Read the passage\.\s*Answer in Japanese\./)).toBeTruthy();
    const ruby = [...container.querySelectorAll('ruby')].map((r) => r.textContent);
    expect(ruby).toEqual(['山やま', '川かわ', '近くちかく']);
    const vertical = container.querySelector('[data-roles~="vertical"]');
    expect(vertical?.textContent).toContain('のちかくに');
    expect(container.querySelector('[data-roles~="glossary"]')?.textContent).toContain('near');
    const picture = screen.getByRole('img', { name: 'a synthetic picture' });
    expect(picture.getAttribute('src')).toBe(SYNTHETIC_PNG);
    expect(screen.getByText(/How many\?/)).toBeTruthy();
  });

  it('R38: node text is shown as text, never as HTML', async () => {
    const pack = makeSyntheticPack();
    const [first, ...rest] = pack.readings ?? [];
    if (!first) throw new Error('fixture has no reading');
    const { container } = openReading(FIRST, {
      readings: [
        { ...first, body: [...first.body, { t: 'p', c: ['<b>bold</b><img src=x onerror=alert(1)>'] }] },
        ...rest,
      ],
    });
    expect(await screen.findByText('<b>bold</b><img src=x onerror=alert(1)>')).toBeTruthy();
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelectorAll('img')).toHaveLength(0);
  });

  it('R38: a table keeps its cells and spans, and a picture missing from the pack shows its description', async () => {
    const pack = makeSyntheticPack();
    const [first, ...rest] = pack.readings ?? [];
    if (!first) throw new Error('fixture has no reading');
    const table = {
      t: 'table',
      c: [
        { t: 'tr', c: [{ t: 'td', span: 2, c: ['ひる'] }] },
        {
          t: 'tr',
          c: [
            { t: 'td', c: ['あさ'] },
            { t: 'td', c: ['よる'] },
          ],
        },
      ],
    } as const;
    const { container } = openReading(FIRST, {
      readings: [
        { ...first, body: [...first.body, table, { t: 'img', file: 'gone.png', alt: 'a lost map' }] },
        ...rest,
      ],
    });
    await screen.findByText('ひる');
    expect(container.querySelector('table > tbody > tr > td')?.getAttribute('colspan')).toBe('2');
    expect(container.querySelectorAll('td')).toHaveLength(3);
    expect(screen.getByText('a lost map')).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('R9: each blank is a typed Japanese field', async () => {
    openReading(SECOND);
    await screen.findByLabelText('Answer 1');
    for (const n of [1, 2, 3]) {
      const input = field(n);
      expect(input.getAttribute('lang')).toBe('ja');
      expect(input.getAttribute('autocapitalize')).toBe('off');
      expect(input.getAttribute('autocorrect')).toBe('off');
      expect(input.getAttribute('spellcheck')).toBe('false');
    }
    expect(screen.queryByLabelText('Answer 4')).toBeNull();
  });

  it('R40: a typed answer that differs only in width, case, punctuation or kana kind is accepted', async () => {
    const { attempts } = openReading(FIRST);
    await screen.findByLabelText('Answer 1');
    type(1, ' モリ。');
    type(2, 'Ｂ');
    check();
    expect(screen.getAllByText('✓ Right')).toHaveLength(2);
    expect(await screen.findByText('Result: 100 % (2 of 2)')).toBeTruthy();
    await waitFor(() => {
      expect(attempts()).toHaveLength(1);
    });
  });

  it('R41: a wrong automatic answer shows the accepted answers and cannot be overridden', async () => {
    openReading(FIRST);
    await screen.findByLabelText('Answer 1');
    type(1, 'やま');
    check();
    expect(screen.getByText('✗ Accepted: もり, モリ')).toBeTruthy();
    expect(screen.getByText('✗ Accepted: b')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'I was right' })).toBeNull();
    expect(field(1).readOnly).toBe(true);
    expect(screen.queryByRole('button', { name: 'Check answers' })).toBeNull();
    expect(await screen.findByText('Result: 0 % (0 of 2)')).toBeTruthy();
  });

  it('R41: a long Japanese or English answer is shown next to the model answer and marked by the user', async () => {
    const { attempts } = openReading(SECOND);
    await screen.findByLabelText('Answer 1');
    type(1, '3');
    type(2, 'やまのそばにかわがある');
    type(3, 'a free note');
    check();
    const self = screen.getByRole('group', { name: 'Answer 2: mark it yourself' });
    expect(within(self).getByText('やまのそばにかわがある')).toBeTruthy();
    expect(within(self).getByText('やまのちかくにかわがありますよ。')).toBeTruthy();
    expect(screen.queryByText(/Result:/)).toBeNull();
    expect(attempts()).toHaveLength(0);
    fireEvent.click(within(self).getByRole('button', { name: 'I was wrong' }));
    expect(await screen.findByText('Result: 50 % (1 of 2)')).toBeTruthy();
    expect(within(self).queryByRole('button', { name: 'I was right' })).toBeNull();
    expect(within(self).getByText('Marked wrong')).toBeTruthy();
    // The free blank is not counted.
    await waitFor(() => {
      expect(attempts()).toEqual([
        expect.objectContaining({ kind: 'readingAttempt', readingId: SECOND, correct: 1, counted: 2, ts: 5000 }),
      ]);
    });
  });

  it('R40: an empty self-marked answer is shown as wrong without asking', async () => {
    openReading(SECOND);
    await screen.findByLabelText('Answer 1');
    type(1, 'みっつ');
    check();
    expect(screen.queryByRole('button', { name: 'I was right' })).toBeNull();
    expect(screen.getByText('✗ No answer. Model answer: やまのちかくにかわがありますよ。')).toBeTruthy();
    expect(await screen.findByText('Result: 50 % (1 of 2)')).toBeTruthy();
  });

  it('R42: the finished attempt is recorded once, and a reading left before that records nothing', async () => {
    const left = openReading(SECOND);
    await screen.findByLabelText('Answer 1');
    type(2, 'a sentence');
    check();
    left.unmount();
    expect(left.attempts()).toHaveLength(0);
    expect(left.sync.calls).not.toContain('requestSync');
    cleanup();

    const done = openReading(FIRST);
    await screen.findByLabelText('Answer 1');
    check();
    await screen.findByText('Result: 0 % (0 of 2)');
    await waitFor(() => {
      expect(done.sync.calls).toContain('requestSync');
    });
    expect(done.attempts()).toHaveLength(1);
    expect(done.sync.calls.filter((c) => c === 'requestSync')).toHaveLength(1);
  });

  it('R42: the result is shown once the attempt is stored, so a screen opened next already counts it', async () => {
    const progress = createMemoryProgressRepository(counterIds('device'), { events: [UNLOCKED] });
    let store: () => void = () => undefined;
    const held = {
      ...progress,
      appendEvent: (event: ProgressEvent) =>
        new Promise<void>((resolve) => {
          store = () => {
            void progress.appendEvent(event).then(resolve);
          };
        }),
    };
    renderApp({
      path: `/reading/${encodeURIComponent(FIRST)}`,
      repository: createMemoryRepository(() => new Date('2026-12-20T09:00:00.000Z'), makeSyntheticPack()),
      progress: held,
    });
    await screen.findByLabelText('Answer 1');
    check();
    expect(await screen.findByText('Saving your result…')).toBeTruthy();
    expect(screen.queryByText(/Result:/)).toBeNull();
    store();
    expect(await screen.findByText('Result: 0 % (0 of 2)')).toBeTruthy();
    expect(progress.stored().filter((e) => e.kind === 'readingAttempt')).toHaveLength(1);
  });

  it('R42: a result that cannot be stored is still shown, with the error', async () => {
    const progress = createMemoryProgressRepository(counterIds('device'), { events: [UNLOCKED] });
    renderApp({
      path: `/reading/${encodeURIComponent(FIRST)}`,
      repository: createMemoryRepository(() => new Date('2026-12-20T09:00:00.000Z'), makeSyntheticPack()),
      progress: { ...progress, appendEvent: () => Promise.reject(new Error('disk full')) },
    });
    await screen.findByLabelText('Answer 1');
    check();
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Could not save the result: disk full');
    expect(screen.getByText('Result: 0 % (0 of 2)')).toBeTruthy();
  });

  it('R42: the reading is untimed', async () => {
    openReading(FIRST);
    await screen.findByLabelText('Answer 1');
    expect(screen.queryByTestId('timer-fill')).toBeNull();
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('R39: a locked reading shows what it still needs and no fields', async () => {
    openReading(FIRST, { events: [] });
    expect(await screen.findByText('Lesson 1: Kanas: 228, Kanjis: 0, Lessons: 1 to learn.')).toBeTruthy();
    expect(screen.queryByLabelText('Answer 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Check answers' })).toBeNull();
  });

  it('R38: an unknown reading says it is not in the content pack', async () => {
    openReading('reading:9-nothing');
    expect(await screen.findByText('This reading is not in the content pack.')).toBeTruthy();
  });
});
