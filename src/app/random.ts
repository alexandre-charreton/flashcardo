/** The app's random source (ADR-013): 32-bit values from the platform crypto, scaled to [0, 1). */
import type { Rng } from '../domain/types';

export function cryptoRng(
  source: { getRandomValues(a: Uint32Array<ArrayBuffer>): Uint32Array<ArrayBuffer> } = globalThis.crypto,
): Rng {
  const buffer = new Uint32Array(1);
  return {
    next() {
      source.getRandomValues(buffer);
      return (buffer[0] ?? 0) / 2 ** 32;
    },
  };
}
