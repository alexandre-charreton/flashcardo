// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FaceView } from '../../../src/ui/study/FaceView';
import { kana, kanji, meaning, reading, romaji, word, YAMAKAWA } from '../../support/questions';

afterEach(() => {
  cleanup();
});

const learned = (set: string) => (k: string) => set.includes(k);
const rts = (el: HTMLElement): string[] => [...el.querySelectorAll('rt')].map((rt) => rt.textContent ?? '');

describe('FaceView', () => {
  it('R25: kana and rōmaji faces show their text, the kana in Japanese type', () => {
    const { container: k } = render(<FaceView face={kana('か')} isKanjiLearned={learned('')} role="prompt" />);
    expect(k.textContent).toBe('か');
    expect(k.querySelector('[lang="ja"]')).not.toBeNull();
    cleanup();
    const { container: r } = render(<FaceView face={romaji('ka')} isKanjiLearned={learned('')} role="option" />);
    expect(r.textContent).toBe('ka');
    expect(r.querySelector('[lang="ja"]')).toBeNull();
  });

  it('R27: kanji and reading faces are Japanese text', () => {
    const { container } = render(
      <>
        <FaceView face={kanji('山')} isKanjiLearned={learned('')} role="prompt" />
        <FaceView face={reading('やま')} isKanjiLearned={learned('')} role="option" />
      </>,
    );
    expect([...container.querySelectorAll('[lang="ja"]')].map((e) => e.textContent)).toEqual(['山', 'やま']);
  });

  it('R35: a meaning face shows (tr.) / (intr.)', () => {
    const { container } = render(
      <FaceView face={meaning('to open (tr.)')} isKanjiLearned={learned('')} role="option" />,
    );
    expect(container.textContent).toBe('to open (tr.)');
  });

  it('R36, R37: a word face shows furigana over unlearned kanji only, and none when the face turns it off', () => {
    const { container } = render(<FaceView face={word(YAMAKAWA)} isKanjiLearned={learned('山')} role="option" />);
    expect(rts(container)).toEqual(['かわ']);
    cleanup();
    const { container: none } = render(
      <FaceView face={word(YAMAKAWA, false)} isKanjiLearned={learned('')} role="prompt" />,
    );
    expect(rts(none)).toEqual([]);
    expect(none.textContent).toBe('山川');
  });
});
