// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WrittenSegment } from '../../../src/domain/items';
import { WrittenForm } from '../../../src/ui/WrittenForm';

afterEach(() => {
  cleanup();
});

const YAMAKAWA_NO: readonly WrittenSegment[] = [
  { text: '山', reading: 'やま', kanji: ['山'] },
  { text: '川', reading: 'かわ', kanji: ['川'] },
  { text: 'の', kanji: [] },
];

const readings = (container: HTMLElement): string[] =>
  [...container.querySelectorAll('rt')].map((rt) => rt.textContent);

describe('WrittenForm', () => {
  it('R36: every kanji shows its furigana while it is not learned', () => {
    const { container } = render(<WrittenForm segments={YAMAKAWA_NO} isLearned={() => false} />);
    expect(readings(container)).toEqual(['やま', 'かわ']);
    expect([...container.querySelectorAll('ruby')].map((r) => r.firstChild?.textContent)).toEqual(['山', '川']);
    expect(container.textContent).toBe('山やま川かわの');
  });

  it('R36: furigana disappears above a learned kanji and stays above an unlearned one', () => {
    const { container } = render(<WrittenForm segments={YAMAKAWA_NO} isLearned={(k) => k === '山'} />);
    expect(readings(container)).toEqual(['かわ']);
    expect(container.textContent).toBe('山川かわの');
  });

  it('R36: with furigana switched off no reading is rendered', () => {
    const { container } = render(<WrittenForm segments={YAMAKAWA_NO} isLearned={() => false} showFurigana={false} />);
    expect(container.querySelector('ruby')).toBeNull();
    expect(container.textContent).toBe('山川の');
  });
});
