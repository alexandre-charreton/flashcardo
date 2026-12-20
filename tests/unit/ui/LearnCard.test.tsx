// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KANA_ITEMS } from '../../../src/content/kana';
import type { Item } from '../../../src/domain/items';
import { LearnCard } from '../../../src/ui/study/LearnCard';
import { makeSyntheticPack } from '../../support/make-pack';

afterEach(() => {
  cleanup();
});

const pack = makeSyntheticPack();
const lesson = (id: string): Item => {
  const item = pack.lessons.find((i) => i.id === id);
  if (!item) throw new Error(`fixture has no ${id}`);
  return item;
};
const field = (term: string): HTMLElement => {
  const dt = screen.getByText(term, { selector: 'dt' });
  const dd = dt.nextElementSibling;
  if (!(dd instanceof HTMLElement)) throw new Error(`no <dd> after ${term}`);
  return dd;
};
const show = (item: Item, learned = ''): HTMLElement =>
  render(<LearnCard item={item} isKanjiLearned={(k) => learned.includes(k)} />).container;

describe('LearnCard', () => {
  it('R52: a kana card shows the kana and its rōmaji', () => {
    const ka = KANA_ITEMS.find((k) => k.kana === 'か');
    if (!ka) throw new Error('fixture');
    show(ka);
    expect(screen.getByTestId('card-glyph').textContent).toBe('か');
    expect(field('Rōmaji').textContent).toBe('ka');
  });

  it('R52: a kanji card shows the kanji, its meaning, On and Kun readings in hiragana and its lesson', () => {
    const [, river] = pack.kanji;
    if (!river) throw new Error('fixture');
    show({ ...river, on: ['せん', 'さん'] });
    expect(screen.getByTestId('card-glyph').textContent).toBe('川');
    expect(field('Meaning').textContent).toBe('river, stream');
    expect(field('On').textContent).toBe('せん、さん');
    expect(field('Kun').textContent).toBe('かわ');
    expect(field('Lesson').textContent).toBe('3');
    cleanup();
    show({ ...river, kun: [] });
    expect(field('Kun').textContent).toBe('—');
  });

  it('R52, R49, R36: a word card shows the written form with furigana, reading, meanings, labels, lesson and the example', () => {
    const container = show(lesson('lesson:deck:1001'), '山');
    const written = screen.getByTestId('card-written');
    expect(written.textContent).toBe('山川かわ');
    expect([...written.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['かわ']);
    expect(field('Reading').textContent).toBe('やまかわ');
    expect(field('Meaning').textContent).toBe('hills and streams');
    expect(field('Lesson').textContent).toBe('3');
    const example = field('Example');
    expect(example.querySelector('strong rt')?.textContent).toBe('やまかわ');
    expect(within(example).getByText('Lovely hills and streams, right?')).toBeDefined();
    expect(within(container).queryByText('expression')).toBeNull();
  });

  it('R52, R34, R35: an expression card shows its label and hint; a verb shows (intr.)', () => {
    show(lesson('lesson:deck:1002'));
    expect(screen.getByText('expression')).toBeDefined();
    expect(field('Hint').textContent).toBe('+ noun');
    expect(screen.queryByText('Example', { selector: 'dt' })).toBeNull();
    cleanup();
    show(lesson('lesson:deck:1003'));
    expect(field('Meaning').textContent).toBe('to wake up (intr.)');
  });
});
