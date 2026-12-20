import { describe, expect, it } from 'vitest';
import { pickOne, randomInt, seededRng, shuffle, weightedSample } from '../../../src/domain/random';

const SEEDS = Array.from({ length: 200 }, (_, i) => i * 7919 + 1);
const draws = (seed: number, n: number): number[] => {
  const rng = seededRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe('random', () => {
  it('the same seed gives the same sequence, other seeds another, all in [0, 1)', () => {
    expect(draws(42, 50)).toEqual(draws(42, 50));
    expect(draws(42, 50)).not.toEqual(draws(43, 50));
    const values = SEEDS.flatMap((seed) => draws(seed, 50));
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(values.length * 0.99);
  });

  it('randomInt stays in range and reaches every value; empty ranges are refused', () => {
    const rng = seededRng(1);
    const seen = new Set(Array.from({ length: 500 }, () => randomInt(rng, 7)));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(() => randomInt(rng, 0)).toThrow();
    expect(() => randomInt(rng, 2.5)).toThrow();
  });

  it('pickOne returns an element and refuses an empty list', () => {
    const rng = seededRng(2);
    const items = ['a', 'b', 'c'];
    const seen = new Set(Array.from({ length: 100 }, () => pickOne(rng, items)));
    expect([...seen].sort()).toEqual(items);
    expect(() => pickOne(rng, [])).toThrow();
  });

  it('shuffle is a permutation, leaves its input unchanged and varies with the seed', () => {
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8]);
    const orders = new Set<string>();
    for (const seed of SEEDS) {
      const out = shuffle(seededRng(seed), input);
      expect([...out].sort((a, b) => a - b)).toEqual([...input]);
      orders.add(out.join(','));
    }
    expect(input).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(orders.size).toBeGreaterThan(150);
  });

  it('weightedSample never repeats a value and returns min(n, entries) values', () => {
    const entries = ['a', 'b', 'c', 'd', 'e'].map((value, i) => ({ value, weight: i + 1 }));
    for (const seed of SEEDS) {
      const rng = seededRng(seed);
      const three = weightedSample(rng, entries, 3);
      expect(three).toHaveLength(3);
      expect(new Set(three).size).toBe(3);
      const all = weightedSample(rng, entries, 99);
      expect([...all].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    }
    expect(weightedSample(seededRng(1), [], 3)).toEqual([]);
    expect(() => weightedSample(seededRng(1), [{ value: 'x', weight: 0 }], 1)).toThrow();
  });

  it('R45: an entry of weight 3 is drawn about 3 times as often as one of weight 1', () => {
    const rng = seededRng(2026);
    const entries = [
      { value: 'heavy', weight: 3 },
      { value: 'light', weight: 1 },
    ];
    let heavy = 0;
    const n = 30_000;
    for (let i = 0; i < n; i++) if (weightedSample(rng, entries, 1)[0] === 'heavy') heavy++;
    const ratio = heavy / (n - heavy);
    expect(ratio).toBeGreaterThan(2.7);
    expect(ratio).toBeLessThan(3.3);
  });
});
