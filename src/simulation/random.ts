export function createRandom(seed: number): () => number {
  let state = seed >>> 0;

  const multiplier = 1664525;
  const increment = 1013904223;
  const modulus = 2 ** 32;

  return function next(): number {

    state = (multiplier * state + increment) % modulus;

    return state/modulus
  }
}

/**
 * Derives an independent seed for a named random stream (e.g. traffic) so that
 * separate exogenous inputs never share — or shift — each other's sequences.
 * 32-bit integer mixing (murmur3 finalizer); deterministic and platform-independent.
 */
export function deriveSeed(seed: number, stream: number): number {
  let h = ((seed >>> 0) ^ Math.imul(stream >>> 0, 0x9e3779b9)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
