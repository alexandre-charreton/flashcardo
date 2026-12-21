// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProgressEvent } from '../../../src/domain/events';
import { isLearned, projectProgress, scoreOf } from '../../../src/domain/progress';
import { createFakeSync } from '../../support/fake-sync';
import { EventLog } from '../../support/make-events';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { createMemoryRepository } from '../../support/memory-repository';
import { renderApp } from '../../support/render-app';
import { TEST_NOW } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

function open(path: string, events: readonly ProgressEvent[] = [], withPack = true) {
  const progress = createMemoryProgressRepository(() => 'pc', { events });
  const sync = createFakeSync();
  renderApp({
    path,
    progress,
    sync,
    repository: createMemoryRepository(() => new Date(TEST_NOW), withPack ? makeSyntheticPack() : undefined),
  });
  return { progress, sync, projected: () => projectProgress(progress.stored()) };
}

const list = (): Promise<HTMLElement> => screen.findByRole('list', { name: 'Items' });
const rows = async (): Promise<HTMLElement[]> => within(await list()).getAllByRole('listitem');
const tick = async (name: RegExp): Promise<void> => {
  fireEvent.click(within(await list()).getByRole('checkbox', { name }));
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const choose = (label: string, value: string): void => {
  const select = screen.getByLabelText<HTMLSelectElement>(label);
  const option = [...select.options].find((o) => o.text === value);
  if (!option) throw new Error(`no option ${value}`);
  fireEvent.change(select, { target: { value: option.value } });
};

describe('ScoresScreen', () => {
  it('R53, R4: every item shows its score, "known" or "Not learned"', async () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:山', 'kanji:川']);
    log.scoreSet(['kanji:川'], 9);
    open('/scores/kanji', log.events);
    expect((await rows()).map((r) => r.textContent)).toEqual([
      expect.stringMatching(/山.*mountain.*Score 0/),
      expect.stringMatching(/川.*river.*Score 9, known/),
      expect.stringMatching(/田.*rice field.*Not learned/),
    ]);
    expect(screen.getByRole('heading', { level: 1, name: 'Scores' })).toBeDefined();
  });

  it('R53: one ticked item gets the chosen score at once, and the list and sync follow', async () => {
    const { projected, sync } = open('/scores/kanji');
    await tick(/川/);
    choose('New score', '7');
    press('Set score');
    expect(await screen.findByText('1 item set to score 7.')).toBeDefined();
    expect(scoreOf(projected(), 'kanji:川')).toBe(7);
    expect(isLearned(projected(), 'kanji:川')).toBe(true);
    await waitFor(async () => {
      expect((await rows())[1]?.textContent).toContain('Score 7');
    });
    expect(sync.calls).toContain('requestSync');
    // The selection is used up.
    expect(within(await list()).queryAllByRole('checkbox', { checked: true })).toEqual([]);
  });

  it('R53: a selection is changed only after a confirmation that says how many items', async () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:山']);
    const { projected } = open('/scores/kanji', log.events);
    await tick(/山/);
    await tick(/川/);
    choose('New score', '10');
    press('Set score');
    expect(
      screen.getByText('Set 2 items to score 10? 1 of them is not learned yet and will count as learned.'),
    ).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change 2 items' }));
    press('Cancel');
    expect(scoreOf(projected(), 'kanji:山')).toBe(0);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Set score' }));
    // Cancelling keeps the selection.
    press('Set score');
    press('Change 2 items');
    expect(await screen.findByText('2 items set to score 10.')).toBeDefined();
    expect(scoreOf(projected(), 'kanji:山')).toBe(10);
    expect(scoreOf(projected(), 'kanji:川')).toBe(10);
    expect(scoreOf(projected(), 'kanji:田')).toBe(0);
  });

  it('R53: "Not learned" puts items back after its own confirmation', async () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:山', 'kanji:川']);
    const { projected } = open('/scores/kanji', log.events);
    await tick(/山/);
    await tick(/川/);
    choose('New score', 'Not learned');
    press('Set score');
    expect(
      screen.getByText('Put 2 items back to not learned? Their scores are lost, and Learning offers them again.'),
    ).toBeDefined();
    press('Change 2 items');
    expect(await screen.findByText('2 items put back to not learned.')).toBeDefined();
    expect(isLearned(projected(), 'kanji:山')).toBe(false);
  });

  it('R53: "Select all" takes every item that matches, also those not on screen; a new filter clears the selection', async () => {
    const { projected } = open('/scores/kana');
    expect(await rows()).toHaveLength(50);
    choose('Script', 'Hiragana');
    press('Select all 104 items');
    expect(screen.getByText('104 selected')).toBeDefined();
    choose('New score', '8');
    press('Set score');
    expect(
      screen.getByText('Set 104 items to score 8? They are not learned yet and will count as learned.'),
    ).toBeDefined();
    press('Change 104 items');
    expect(await screen.findByText('104 items set to score 8.')).toBeDefined();
    expect(scoreOf(projected(), 'kana:ん')).toBe(8);
    expect(isLearned(projected(), 'kana:ア')).toBe(false);

    press('Select all 104 items');
    choose('Script', 'Katakana');
    expect(screen.getByText('0 selected')).toBeDefined();
    expect((await rows())[0]?.textContent).toContain('ア');
    press('Show more');
    expect(await rows()).toHaveLength(100);
  });

  it('R53: the lesson filter and the search narrow the list, and a search clears the selection', async () => {
    open('/scores/kanji');
    await list();
    choose('Lesson', 'Lesson 4');
    expect((await rows()).map((r) => r.textContent)).toEqual([expect.stringContaining('田')]);
    choose('Lesson', 'All lessons');
    await tick(/山/);
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'river' } });
    expect((await rows()).map((r) => r.textContent)).toEqual([expect.stringContaining('川')]);
    expect(screen.getByText('0 selected')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Search'), { target: { value: 'nothing like this' } });
    expect(screen.getByText('No item matches.')).toBeDefined();
  });

  it('R53: without a ticked item or a chosen score nothing changes, and the page says what is missing', async () => {
    const { progress } = open('/scores/kanji');
    await list();
    press('Set score');
    expect(screen.getByText('Tick at least one item first.')).toBeDefined();
    await tick(/山/);
    press('Set score');
    expect(screen.getByText('Choose a score first.')).toBeDefined();
    expect(progress.stored()).toEqual([]);
  });

  it('R53: a failed write is shown and keeps the selection', async () => {
    const { progress } = open('/scores/kanji');
    progress.appendEvents = () => Promise.reject(new Error('disk full'));
    await tick(/山/);
    choose('New score', '5');
    press('Set score');
    expect((await screen.findByRole('alert')).textContent).toBe('The scores could not be saved: disk full');
    expect(screen.getByText('1 selected')).toBeDefined();
  });

  it('R53: scores that a sync brings show in the open page', async () => {
    const { progress, sync } = open('/scores/kanji');
    await list();
    const log = new EventLog();
    log.scoreSet(['kanji:山'], 4);
    await progress.appendEvents(log.events);
    sync.bump();
    expect(await screen.findByText('Score 4')).toBeDefined();
  });

  it('R53, R24: without a content pack, Kanjis and Lessons ask for one; Kanas work', async () => {
    open('/scores/lesson', [], false);
    expect(await screen.findByText(/Import a content pack to see these items/)).toBeDefined();
    cleanup();
    open('/scores/kana', [], false);
    expect(await rows()).toHaveLength(50);
  });

  it('R53, R1: Settings opens the page; its tabs are Kanas, Kanjis and Lessons, and there is none for Reading', async () => {
    open('/settings');
    fireEvent.click(await screen.findByRole('link', { name: 'Change scores by hand' }));
    const tabs = within(await screen.findByRole('navigation', { name: 'Categories' })).getAllByRole('link');
    expect(tabs.map((t) => t.textContent)).toEqual(['Kanas', 'Kanjis', 'Lessons']);
    cleanup();
    open('/scores/reading');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined();
  });

  it('R53: a new search takes an open confirmation away for good and leaves the focus in the search box', async () => {
    const { progress } = open('/scores/kanji');
    await tick(/山/);
    await tick(/川/);
    choose('New score', '10');
    press('Set score');
    const search = screen.getByLabelText('Search');
    search.focus();
    fireEvent.change(search, { target: { value: 'r' } });
    expect(screen.queryByRole('button', { name: /^Change/ })).toBeNull();
    expect(document.activeElement).toBe(search);
    // Two ticked items ask nothing until "Set score" is pressed again.
    press('Select all 2 items');
    expect(screen.queryByRole('button', { name: /^Change/ })).toBeNull();
    expect(progress.stored()).toEqual([]);
  });

  it('R53: items that a synced pack takes out of the list are not changed', async () => {
    const pack = makeSyntheticPack();
    const repository = createMemoryRepository(() => new Date(TEST_NOW), pack);
    const progress = createMemoryProgressRepository(() => 'pc');
    const sync = createFakeSync();
    renderApp({ path: '/scores/kanji', progress, sync, repository });
    await list();
    press('Select all 3 items');
    await repository.replacePack(makeSyntheticPack({ kanji: pack.kanji.slice(0, 2) }));
    sync.bump();
    expect(await screen.findByText('2 selected')).toBeDefined();
    choose('New score', '6');
    press('Set score');
    press('Change 2 items');
    expect(await screen.findByText('2 items set to score 6.')).toBeDefined();
    expect(progress.stored()).toMatchObject([{ kind: 'scoreSet', itemIds: ['kanji:山', 'kanji:川'] }]);
  });
});
