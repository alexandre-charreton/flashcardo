// @vitest-environment jsdom
/** The grammar Learn card (R52.4, ADR-021 §6). Synthetic pack only (R24). */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GrammarItem, GrammarPoint } from '../../../src/domain/items';
import { GrammarCard } from '../../../src/ui/study/GrammarCard';
import { makeSyntheticPack } from '../../support/make-pack';

afterEach(() => {
  cleanup();
});

const pack = makeSyntheticPack();
const page = (id: string): GrammarItem => {
  const item = pack.lessons.find((i) => i.id === id);
  if (item?.subtype !== 'grammar') throw new Error(`fixture has no grammar page ${id}`);
  return item;
};
const POINT = pack.grammarPoints?.[0] as GrammarPoint;
const follows = (a: Element, b: Element): boolean =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

describe('GrammarCard', () => {
  it('R52: the grammar Learn card shows the name, the explanation, the instruction, 2 examples and the lesson, in order', () => {
    render(<GrammarCard item={page('lesson:gr:4-grammar-1')} point={POINT} />);
    const name = screen.getByRole('heading', { level: 2 });
    expect(name.textContent).toBe('Xてください');
    expect(screen.getByText('page 1, problem I')).toBeDefined();
    const explanation = screen.getByRole('region', { name: 'Explanation' });
    expect(explanation.textContent).toContain('みてください。');
    expect(explanation.textContent).toContain('A polite request.');
    // A long explanation scrolls inside its box; the keyboard can reach it to scroll.
    expect(explanation.tabIndex).toBe(0);
    const instruction = screen.getByTestId('card-instruction');
    expect(instruction.textContent).toBe('Ask politely, using the form Xてください.みるto look');
    const examples = screen.getByRole('list', { name: 'Examples' });
    expect(
      within(examples)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['みる → みてください。', 'たべる → たべてください。']);
    const lesson = screen.getByText('Lesson', { selector: 'dt' });
    expect(lesson.nextElementSibling?.textContent).toBe('4');
    const order = [name, explanation, instruction, examples, lesson];
    for (let i = 1; i < order.length; i++) expect(follows(order[i - 1] as Element, order[i] as Element)).toBe(true);
  });

  it('R52: a grammar page without a link shows no explanation; one cue gives one example', () => {
    render(<GrammarCard item={page('lesson:gr:4-grammar-2')} point={null} />);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Counting things');
    expect(screen.queryByRole('region', { name: 'Explanation' })).toBeNull();
    expect(screen.queryByTestId('card-instruction')).toBeNull();
    const examples = within(screen.getByRole('list', { name: 'Examples' })).getAllByRole('listitem');
    expect(examples.map((li) => li.textContent)).toEqual(['How many? → みっつ']);
    // The cue's picture comes from the page.
    expect(screen.getByRole('img', { name: 'three dots' }).getAttribute('src')).toMatch(/^data:image\/png;base64,/);
  });

  it('R52: while the explanation loads, the card says so', () => {
    render(<GrammarCard item={page('lesson:gr:4-grammar-1')} point={undefined} />);
    expect(screen.getByText('Loading the explanation…')).toBeDefined();
  });
});
