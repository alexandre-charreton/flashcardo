// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ContentPack } from '../../../src/content/schema';
import type { ContentRepository } from '../../../src/data/contentRepository';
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
const detailPath = (category: string, id: string): string => `/browse/${category}/${encodeURIComponent(id)}`;

function openDetail(category: string, id: string, pack: ContentPack = makeSyntheticPack()): void {
  renderApp({ path: detailPath(category, id), repository: createMemoryRepository(clock, pack) });
}

/** The <dd> of the term `term`, once the detail is shown. */
async function field(term: string): Promise<HTMLElement> {
  const dt = await screen.findByText(term, { selector: 'dt' });
  const dd = dt.nextElementSibling;
  if (!(dd instanceof HTMLElement) || dd.tagName !== 'DD') throw new Error(`no <dd> after ${term}`);
  return dd;
}

describe('ItemDetailScreen', () => {
  it("R27: a kanji detail shows its on'yomi and kun'yomi in hiragana and its meanings", async () => {
    openDetail('kanji', 'kanji:川');
    expect((await field('Kanji')).textContent).toBe('川');
    expect((await field("On'yomi")).textContent).toBe('せん');
    expect((await field("Kun'yomi")).textContent).toBe('かわ');
    expect((await field('Meanings')).textContent).toBe('river, stream');
    expect((await field('Lesson')).textContent).toBe('3');
  });

  it('R27: several readings are joined with 、 and a missing kind shows —', async () => {
    const pack = makeSyntheticPack();
    const [first, ...rest] = pack.kanji;
    if (!first) throw new Error('fixture has no kanji');
    openDetail(
      'kanji',
      'kanji:山',
      makeSyntheticPack({ kanji: [{ ...first, on: ['さん', 'せん'], kun: [] }, ...rest] }),
    );
    expect((await field("On'yomi")).textContent).toBe('さん、せん');
    expect((await field("Kun'yomi")).textContent).toBe('—');
  });

  it('R34: a word detail shows its hints apart from its meanings', async () => {
    openDetail('lesson', 'lesson:deck:1002');
    expect((await field('Meanings')).textContent).toBe('here is ～');
    expect((await field('Hints')).textContent).toBe('+ noun');
    expect((await field('Type')).textContent).toBe('Expression');
  });

  it('R35: a verb detail shows its transitivity after the meaning', async () => {
    openDetail('lesson', 'lesson:deck:1003');
    expect((await field('Meanings')).textContent).toBe('to wake up (intr.)');
    expect((await field('Type')).textContent).toBe('Word');
    expect(screen.queryByText('Hints', { selector: 'dt' })).toBeNull();
  });

  it('R36: the item detail shows furigana only over kanji not yet learned', async () => {
    const log = new EventLog();
    log.learn('kanji', ['kanji:川']);
    renderApp({
      path: detailPath('lesson', 'lesson:deck:1001'),
      repository: createMemoryRepository(clock, makeSyntheticPack()),
      progress: createMemoryProgressRepository(counterIds(), { events: log.events }),
    });
    const written = await field('Written form');
    await waitFor(() => {
      expect([...written.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['やま']);
    });
  });

  it('R49: a deck word shows its example sentence with furigana, the target word emphasised and the English', async () => {
    openDetail('lesson', 'lesson:deck:1001');
    const written = await field('Written form');
    expect([...written.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['やま', 'かわ']);
    expect((await field('Reading')).textContent).toBe('やまかわ');
    expect((await field('Source')).textContent).toBe('Genki vocabulary list');
    const example = await field('Example');
    const strong = example.querySelector('strong');
    expect(strong?.querySelector('ruby')?.firstChild?.textContent).toBe('山川');
    expect(strong?.querySelector('rt')?.textContent).toBe('やまかわ');
    expect(within(example).getByText('Lovely hills and streams, right?')).toBeDefined();
    expect(example.textContent).toContain('きれいな');
    expect(example.textContent).toContain('ですね。');
  });

  it('R29: an extra word shows its source and no example', async () => {
    const pack = makeSyntheticPack();
    const extra = pack.lessons.find((item) => item.subtype !== 'grammar' && item.source === 'rw');
    if (!extra) throw new Error('fixture has no reading-passage word');
    openDetail('lesson', extra.id, pack);
    expect((await field('Source')).textContent).toBe('Reading passage');
    expect((await field('Lesson')).textContent).toBe('4');
    expect(screen.queryByText('Example', { selector: 'dt' })).toBeNull();
  });

  it("R52: a grammar item's detail shows its name, explanation, instruction, examples and lesson", async () => {
    openDetail('lesson', 'lesson:gr:4-grammar-1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Grammar' })).toBeDefined();
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Xてください');
    expect(screen.getByText('page 1, problem I')).toBeDefined();
    // The linked point is read from the stored pack.
    expect((await screen.findByRole('region', { name: 'Explanation' })).textContent).toContain('A polite request.');
    expect(screen.getByTestId('card-instruction').textContent).toContain('Ask politely');
    const examples = within(screen.getByRole('list', { name: 'Examples' })).getAllByRole('listitem');
    expect(examples.map((li) => li.textContent)).toEqual(['みる → みてください。', 'たべる → たべてください。']);
    expect((await field('Lesson')).textContent).toBe('4');
  });

  it('R52: a grammar detail whose explanation cannot be read still shows the rest', async () => {
    const broken: ContentRepository = {
      ...createMemoryRepository(clock, makeSyntheticPack()),
      getGrammarPoint: () => Promise.reject(new Error('the database is blocked')),
    };
    renderApp({ path: detailPath('lesson', 'lesson:gr:4-grammar-1'), repository: broken });
    expect(await screen.findByRole('list', { name: 'Examples' })).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByText('Loading the explanation…')).toBeNull();
    });
    expect(screen.queryByRole('region', { name: 'Explanation' })).toBeNull();
  });

  it('R25: a kana detail shows its rōmaji, script and group', async () => {
    openDetail('kana', 'kana:ご');
    expect((await field('Kana')).textContent).toBe('ご');
    expect((await field('Rōmaji')).textContent).toBe('go');
    expect((await field('Script')).textContent).toBe('Hiragana');
    expect((await field('Group')).textContent).toBe('Voiced');
    cleanup();
    openDetail('kana', 'kana:フォ');
    expect((await field('Script')).textContent).toBe('Katakana');
    expect((await field('Group')).textContent).toBe('Extended');
  });

  it('R24: an unknown item id shows Item not found', async () => {
    openDetail('lesson', 'lesson:deck:9999');
    expect(await screen.findByText('Item not found.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Back to the list' }).getAttribute('href')).toBe('/browse/lesson');
    cleanup();
    openDetail('kanji', 'lesson:deck:1000');
    expect(await screen.findByText('Item not found.')).toBeDefined();
  });

  it('R28: Back to the list returns to the filtered list it came from', async () => {
    renderApp({ path: '/browse/lesson?lesson=3', repository: createMemoryRepository(clock, makeSyntheticPack()) });
    await screen.findByText('2 items');
    fireEvent.click(screen.getByRole('link', { name: /hills and streams/ }));
    const back = await screen.findByRole('link', { name: 'Back to the list' });
    expect(back.getAttribute('href')).toBe('/browse/lesson?lesson=3');
    fireEvent.click(back);
    expect(await screen.findByText('2 items')).toBeDefined();
  });

  it('R24: a storage error on the detail page is shown with the way back', async () => {
    const broken: ContentRepository = {
      ...createMemoryRepository(clock, makeSyntheticPack()),
      getItem: () => Promise.reject(new Error('the database is blocked')),
    };
    renderApp({ path: detailPath('kanji', 'kanji:山'), repository: broken });
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Could not read the stored content: the database is blocked',
    );
    expect(screen.getByRole('link', { name: 'Back to the list' }).getAttribute('href')).toBe('/browse/kanji');
  });

  it('R1: a detail address with an unknown category shows Page not found', () => {
    renderApp({ path: detailPath('grammar', 'kanji:山') });
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined();
  });
});
