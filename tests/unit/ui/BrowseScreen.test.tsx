// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentPack } from '../../../src/content/schema';
import type { ContentRepository } from '../../../src/data/contentRepository';
import { itemPath } from '../../../src/ui/itemText';
import { makeSyntheticPack } from '../../support/make-pack';
import { createMemoryRepository } from '../../support/memory-repository';
import { EventLog } from '../../support/make-events';
import { createMemoryProgressRepository } from '../../support/memory-progress';
import { renderApp } from '../../support/render-app';
import { counterIds } from '../../support/study-services';

afterEach(() => {
  cleanup();
});

const clock = (): Date => new Date('2026-12-20T09:00:00.000Z');
const withPack = (pack: ContentPack = makeSyntheticPack()): ContentRepository => createMemoryRepository(clock, pack);

/** The links of the item list, once it shows `count` items. */
async function rowsOf(count: string): Promise<HTMLElement[]> {
  expect(await screen.findByText(count)).toBeDefined();
  return within(screen.getByRole('list', { name: 'Items' })).getAllByRole('link');
}

/** A pack with `n` Lessons items (1 per order, lessons 1..3); the memory repository does not validate it. */
function packWithLessons(n: number): ContentPack {
  const base = makeSyntheticPack().lessons[0];
  if (!base) throw new Error('fixture has no Lessons item');
  const lessons = Array.from({ length: n }, (_, i) => ({ ...base, id: `lesson:deck:${2000 + i}`, order: i }));
  return makeSyntheticPack({ lessons });
}

describe('BrowseScreen', () => {
  it('R25: the Kanas tab shows the hiragana chart by default, without any pack', () => {
    renderApp({ path: '/browse/kana' });
    expect(screen.getByRole('heading', { level: 1, name: 'Browse' })).toBeDefined();
    const tabs = within(screen.getByRole('navigation', { name: 'Categories' })).getAllByRole('link');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Kanas', 'Kanjis', 'Lessons', 'Reading']);
    expect(tabs.map((tab) => tab.getAttribute('aria-current'))).toEqual(['page', null, null, null]);
    const scripts = within(screen.getByRole('navigation', { name: 'Script' })).getAllByRole('link');
    expect(scripts.map((s) => [s.textContent, s.getAttribute('aria-current')])).toEqual([
      ['Hiragana', 'page'],
      ['Katakana', null],
    ]);
    expect(screen.getByText('104 items')).toBeDefined();
    const tables = screen.getAllByRole('table');
    expect(tables.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Hiragana, basic',
      'Hiragana, voiced',
      'Hiragana, combined',
    ]);
    expect(tables.flatMap((t) => within(t).getAllByRole('link'))).toHaveLength(104);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('R25: the Katakana switch shows the katakana chart with the extended katakana, and back to Hiragana', async () => {
    renderApp({ path: '/browse/kana' });
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Script' })).getByRole('link', { name: 'Katakana' }));
    expect(await screen.findByText('124 items')).toBeDefined();
    const tables = screen.getAllByRole('table');
    expect(tables.map((t) => t.getAttribute('aria-label'))).toEqual([
      'Katakana, basic',
      'Katakana, voiced',
      'Katakana, combined',
      'Katakana, extended',
    ]);
    expect(tables.flatMap((t) => within(t).getAllByRole('link'))).toHaveLength(124);
    const katakana = screen.getByRole('link', { name: 'Katakana' });
    expect(katakana.getAttribute('aria-current')).toBe('page');
    // A kana link remembers the script, so the detail page's back link returns to this chart.
    fireEvent.click(within(tables[0] as HTMLElement).getAllByRole('link')[0] as HTMLElement);
    fireEvent.click(await screen.findByRole('link', { name: 'Back to the list' }));
    expect(await screen.findByText('124 items')).toBeDefined();
    fireEvent.click(screen.getByRole('link', { name: 'Hiragana' }));
    expect(await screen.findByText('104 items')).toBeDefined();
  });

  it('R25: an unknown script falls back to the hiragana chart', () => {
    renderApp({ path: '/browse/kana?script=romaji' });
    expect(screen.getByText('104 items')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Hiragana' }).getAttribute('aria-current')).toBe('page');
  });

  it('R25: each kana row is a consonant and each column a vowel, with empty cells where no kana exists', () => {
    renderApp({ path: '/browse/kana' });
    const basic = screen.getByRole('table', { name: 'Hiragana, basic' });
    const rows = within(basic).getAllByRole('row');
    const cells = (row: HTMLElement | undefined) =>
      within(row as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent);
    expect(rows).toHaveLength(11);
    expect(cells(rows[0])).toEqual(['あa', 'いi', 'うu', 'えe', 'おo']);
    expect(cells(rows[1])).toEqual(['かka', 'きki', 'くku', 'けke', 'こko']);
    expect(cells(rows[7])).toEqual(['やya', '', 'ゆyu', '', 'よyo']);
    expect(cells(rows[9])).toEqual(['わwa', '', '', '', 'をo']);
    expect(cells(rows[10])).toEqual(['んn', '', '', '', '']);
    const first = within(rows[0] as HTMLElement).getAllByRole('link')[0];
    expect(first?.getAttribute('href')).toBe('/browse/kana/kana%3A%E3%81%82');
    const combined = screen.getByRole('table', { name: 'Hiragana, combined' });
    expect(cells(within(combined).getAllByRole('row')[0])).toEqual(['きゃkya', 'きゅkyu', 'きょkyo']);
  });

  it('R26: the Kanjis tab lists kanji with their meanings and lessons', async () => {
    renderApp({ path: '/browse/kanji', repository: withPack() });
    const rows = await rowsOf('3 items');
    expect(rows.map((row) => row.textContent)).toEqual(['山mountainL3', '川river, streamL3', '田rice fieldL4']);
    expect(rows[0]?.getAttribute('href')).toBe('/browse/kanji/kanji%3A%E5%B1%B1');
  });

  it('R28: the Lessons tab lists words in Genki order with their meanings', async () => {
    const pack = makeSyntheticPack();
    renderApp({ path: '/browse/lesson', repository: withPack(pack) });
    const rows = await rowsOf('8 items');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(pack.lessons.map(itemPath));
    expect(rows[2]?.textContent).toContain('hills and streams');
    expect(rows[2]?.textContent).toContain('L3');
    expect(rows[2]?.querySelectorAll('rt')).toHaveLength(2);
    expect(rows[3]?.textContent).toContain('to wake up (intr.)');
  });

  it('R36: furigana disappears in Browse over a kanji that is learned in Kanjis', async () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:山']);
    const progress = createMemoryProgressRepository(counterIds(), { events: log.events });
    renderApp({ path: '/browse/lesson', repository: withPack(), progress });
    const rows = await rowsOf('8 items');
    await waitFor(() => {
      expect([...(rows[2]?.querySelectorAll('rt') ?? [])].map((rt) => rt.textContent)).toEqual(['かわ']);
    });
  });

  it('R31: expressions carry an expression label in the list', async () => {
    renderApp({ path: '/browse/lesson', repository: withPack() });
    const rows = await rowsOf('8 items');
    expect(rows.map((row) => within(row).queryByText('expression') !== null)).toEqual([
      false,
      true,
      false,
      false,
      true,
      false,
      false,
      false,
    ]);
  });

  it('R30: Browse lists grammar items after the words of their lesson, with their book page and a grammar label', async () => {
    const pack = makeSyntheticPack();
    renderApp({ path: '/browse/lesson', repository: withPack(pack) });
    const rows = await rowsOf('8 items');
    expect(rows[6]?.textContent).toBe('Xてくださいpage 1, problem IgrammarL4');
    expect(rows[7]?.textContent).toBe('Counting thingspage 2, problem IIgrammarL4');
    expect(rows[6]?.getAttribute('href')).toBe('/browse/lesson/lesson%3Agr%3A4-grammar-1');
  });

  it('R28, R30: the lesson filter keeps the grammar items of that lesson', async () => {
    const pack = makeSyntheticPack();
    renderApp({ path: '/browse/lesson?lesson=4', repository: withPack(pack) });
    const ofLesson = pack.lessons.filter((i) => i.lesson === 4);
    const rows = await rowsOf(`${ofLesson.length} items`);
    expect(rows.map((row) => row.getAttribute('href'))).toEqual(ofLesson.map(itemPath));
    expect(rows.filter((row) => within(row).queryByText('grammar') !== null)).toHaveLength(2);
  });

  it('R28: the lesson filter shows only that lesson and survives a reload of the address', async () => {
    const repository = withPack();
    const { router } = renderApp({ path: '/browse/lesson', repository });
    await rowsOf('8 items');
    const select = screen.getByLabelText<HTMLSelectElement>('Lesson');
    expect(await within(select).findByRole('option', { name: 'Lesson 4' })).toBeDefined();
    expect([...select.options].map((option) => option.textContent)).toEqual([
      'All lessons',
      'Lesson 1',
      'Lesson 2',
      'Lesson 3',
      'Lesson 4',
    ]);
    fireEvent.change(select, { target: { value: '3' } });
    expect((await rowsOf('2 items')).map((row) => row.getAttribute('href'))).toEqual([
      '/browse/lesson/lesson%3Adeck%3A1001',
      '/browse/lesson/lesson%3Adeck%3A1003',
    ]);
    expect(router.state.location.search).toBe('?lesson=3');
    cleanup();

    renderApp({ path: '/browse/lesson?lesson=3', repository });
    expect(await rowsOf('2 items')).toHaveLength(2);
    await within(screen.getByLabelText('Lesson')).findByRole('option', { name: 'Lesson 3' });
    expect(screen.getByLabelText<HTMLSelectElement>('Lesson').value).toBe('3');
  });

  it('R26: the Kanjis tab can be filtered by lesson', async () => {
    renderApp({ path: '/browse/kanji?lesson=4', repository: withPack() });
    expect((await rowsOf('1 item')).map((row) => row.textContent)).toEqual(['田rice fieldL4']);
  });

  it('R29: Show more loads the next page until every item is shown', async () => {
    renderApp({ path: '/browse/lesson', repository: withPack(packWithLessons(120)) });
    expect(await rowsOf('120 items')).toHaveLength(50);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: /apple/ })).toHaveLength(100);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => {
      expect(screen.getAllByRole('link', { name: /apple/ })).toHaveLength(120);
    });
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    const hrefs = screen.getAllByRole('link', { name: /apple/ }).map((row) => row.getAttribute('href'));
    expect(new Set(hrefs).size).toBe(120);
  });

  it('R24: Kanjis and Lessons ask for an import when no pack is stored', async () => {
    for (const category of ['kanji', 'lesson']) {
      renderApp({ path: `/browse/${category}` });
      expect(await screen.findByText('Import a content pack to see these items.')).toBeDefined();
      expect(within(screen.getByRole('main')).getByRole('link', { name: 'Import' }).getAttribute('href')).toBe(
        '/import',
      );
      expect(screen.queryByRole('list', { name: 'Items' })).toBeNull();
      cleanup();
    }
  });

  it('R1: the Reading tab lists the readings of the pack', async () => {
    renderApp({ path: '/browse/reading', repository: withPack() });
    const list = await screen.findByRole('list', { name: 'Readings' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('2 items')).toBeDefined();
  });

  it('R1: an unknown category shows Page not found', () => {
    renderApp({ path: '/browse/grammar' });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined();
  });

  it('R28: an address with a lesson that is not a Genki lesson lists every lesson', async () => {
    const repository = withPack();
    for (const lesson of ['abc', '99', '-1', '3.5']) {
      renderApp({ path: `/browse/lesson?lesson=${lesson}`, repository });
      expect(await rowsOf('8 items')).toHaveLength(8);
      expect(screen.getByLabelText<HTMLSelectElement>('Lesson').value).toBe('');
      cleanup();
    }
  });

  it('R28: a word written in kana does not repeat its reading, a word with kanji shows it', async () => {
    renderApp({ path: '/browse/lesson', repository: withPack() });
    const rows = await rowsOf('8 items');
    expect(rows[0]?.textContent).toBe('りんごappleL1');
    expect(rows[2]?.textContent).toBe('山やま川かわやまかわhills and streamsL3');
  });

  it('R24: a storage error in the list is shown instead of the items', async () => {
    const memory = withPack();
    const broken: ContentRepository = {
      ...memory,
      listItems: () => Promise.reject(new Error('the database is blocked')),
    };
    renderApp({ path: '/browse/lesson', repository: broken });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not read the stored content: the database is blocked',
    );
    expect(screen.queryByRole('list', { name: 'Items' })).toBeNull();
  });

  it('R29: a storage error while showing more is shown instead of the items', async () => {
    const memory = withPack(packWithLessons(60));
    let calls = 0;
    const flaky: ContentRepository = {
      ...memory,
      listItems: (query) => {
        calls += 1;
        return calls === 1 ? memory.listItems(query) : Promise.reject(new Error('the database is blocked'));
      },
    };
    renderApp({ path: '/browse/lesson', repository: flaky });
    expect(await rowsOf('60 items')).toHaveLength(50);
    fireEvent.click(screen.getByRole('button', { name: 'Show more' }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not read the stored content: the database is blocked',
    );
  });
});
