import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../../src/ui/global.css', import.meta.url), 'utf8');

/** The custom properties declared in the first block whose selector text matches. */
function tokens(selectorPattern: RegExp): Map<string, string> {
  const match = selectorPattern.exec(css);
  if (!match) throw new Error(`no block for ${String(selectorPattern)}`);
  const start = css.indexOf('{', match.index) + 1;
  const end = css.indexOf('}', start);
  const map = new Map<string, string>();
  for (const [, name, value] of css.slice(start, end).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    if (name && value) map.set(name, value.trim());
  }
  return map;
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`not a #rrggbb colour: ${hex}`);
  const n = parseInt(m[1], 16);
  const channel = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** [text token, background token]. */
const TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ['--color-text', '--color-bg'],
  ['--color-text', '--color-surface'],
  ['--color-muted', '--color-bg'],
  ['--color-muted', '--color-surface'],
  ['--color-accent', '--color-bg'],
  ['--color-accent', '--color-surface'],
  ['--color-accent-text', '--color-accent'],
  ['--color-error', '--color-surface'],
  ['--color-error', '--color-bg'],
  ['--color-correct', '--color-correct-soft'],
  ['--color-wrong', '--color-wrong-soft'],
  ['--color-text', '--color-correct-soft'],
  ['--color-text', '--color-wrong-soft'],
  ['--color-text', '--color-answer-soft'],
];

/** The timer fill against its track: a graphic, so 3:1 (WCAG 1.4.11). */
const BAR_PAIRS = ['--timer-green', '--timer-yellow', '--timer-orange', '--timer-red'].map(
  (t) => [t, '--color-track'] as const,
);

const light = tokens(/^:root\s*\{/m);
const dark = tokens(/^\[data-theme='dark'\]\s*\{/m);
const systemDark = tokens(/:root:not\(\[data-theme='light'\]\)\s*\{/);

describe('theme tokens', () => {
  it.each([
    ['light', light],
    ['dark', dark],
  ])('Phase 4: every text/background token pair has a contrast of at least 4.5:1 (%s)', (_name, theme) => {
    for (const [text, background] of TEXT_PAIRS) {
      const ratio = contrast(theme.get(text) ?? '', theme.get(background) ?? '');
      expect(ratio, `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const [fill, track] of BAR_PAIRS) {
      expect(contrast(theme.get(fill) ?? '', theme.get(track) ?? ''), `${fill} on ${track}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('Phase 4: the dark theme overrides every colour token, and the system dark theme is the same set', () => {
    const colourNames = [...light.keys()].filter((name) => /^--(color|timer)-/.test(name));
    expect(colourNames.length).toBeGreaterThan(10);
    expect([...dark.keys()].sort()).toEqual(colourNames.sort());
    expect(systemDark).toEqual(dark);
  });
});
