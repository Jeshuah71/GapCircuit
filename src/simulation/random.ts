export function createRandom(seed: number): () => number {
  let state = seed >>> 0;

  const multiplier = 1664525;
  const increment = 1013904223;
  const modules = 2 ** 32;

  return function next(): number {

    state = (multiplier * state) + (increment % modules);

    return state/modules
  }
}
