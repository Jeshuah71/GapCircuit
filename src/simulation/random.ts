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
