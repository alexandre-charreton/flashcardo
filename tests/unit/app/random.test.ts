import { describe, expect, it } from 'vitest';
import { cryptoRng } from '../../../src/app/random';

describe('cryptoRng', () => {
  it('R48: cryptoRng gives values in [0, 1) from the crypto source', () => {
    const values = [0, 2 ** 31, 2 ** 32 - 1];
    const source = {
      getRandomValues(a: Uint32Array<ArrayBuffer>): Uint32Array<ArrayBuffer> {
        a[0] = values.shift() ?? 0;
        return a;
      },
    };
    const rng = cryptoRng(source);
    expect(rng.next()).toBe(0);
    expect(rng.next()).toBe(0.5);
    const last = rng.next();
    expect(last).toBeLessThan(1);
    expect(last).toBeGreaterThan(0.999);
  });

  it('R48: by default cryptoRng reads the platform crypto', () => {
    const rng = cryptoRng();
    for (let i = 0; i < 100; i++) {
      const v = rng.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
