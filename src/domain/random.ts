/** Seeded randomness and helpers (ADR-013). Every function takes the injected Rng; nothing here reads Math.random. */
import type { Rng } from './types';

/** mulberry32: 32-bit state, next() in [0, 1). The same seed always gives the same sequence. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return {
    next(): number {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** 0 ≤ n < maxExclusive. */
export function randomInt(rng: Rng, maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive < 1) {
    throw new RangeError(`randomInt needs a whole number ≥ 1, got ${maxExclusive}`);
  }
  return Math.floor(rng.next() * maxExclusive);
}

export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) throw new RangeError('pickOne needs at least one item');
  return items[randomInt(rng, items.length)] as T;
}

/** Fisher–Yates on a copy. */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Without replacement: each pick by weight among the remaining entries. Weights > 0. Returns min(n, entries) values. */
export function weightedSample<T>(
  rng: Rng,
  entries: readonly { readonly value: T; readonly weight: number }[],
  n: number,
): T[] {
  if (entries.some((e) => !(e.weight > 0))) throw new RangeError('weightedSample needs weights > 0');
  const left = [...entries];
  const out: T[] = [];
  while (out.length < n && left.length > 0) {
    const total = left.reduce((sum, e) => sum + e.weight, 0);
    let target = rng.next() * total;
    let index = left.length - 1;
    for (let i = 0; i < left.length; i++) {
      target -= (left[i] as { weight: number }).weight;
      if (target < 0) {
        index = i;
        break;
      }
    }
    const [picked] = left.splice(index, 1);
    out.push((picked as { value: T }).value);
  }
  return out;
}
