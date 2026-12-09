import { describe, it, expect } from "vitest";
import { createRandom } from "../../src/simulation/random";

/** Independent reference LCG using BigInt (exact integer arithmetic). */
function referenceSequence(seed: number, count: number): number[] {
  const a = 1664525n;
  const c = 1013904223n;
  const m = 2n ** 32n;
  let state = BigInt(seed >>> 0);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    state = (a * state + c) % m;
    out.push(Number(state) / 2 ** 32);
  }
  return out;
}

function take(next: () => number, count: number): number[] {
  return Array.from({ length: count }, () => next());
}

describe("createRandom", () => {
  it("produces the expected first number for seed 42 ", () => {
    const random = createRandom(42);

    expect(random()).toBeCloseTo(0.2523451748, 10);

  });

  it("produces identical results with the same seed", () => {
    const randomA = createRandom(42);
    const randomB = createRandom(42);

    expect(randomA()).toBe(randomB());
  });

  it("produces the known sequence for seed 42", () => {
    expect(take(createRandom(42), 5)).toEqual([
      0.2523451747838408,
      0.08812504541128874,
      0.5772811982315034,
      0.22255426598712802,
      0.37566019711084664,
    ]);
  });

  it("matches an exact BigInt reference LCG for many draws", () => {
    for (const seed of [0, 1, 42, 123456789, 2 ** 32 - 1]) {
      expect(take(createRandom(seed), 2000)).toEqual(referenceSequence(seed, 2000));
    }
  });

  it("reproduces long sequences for the same seed", () => {
    expect(take(createRandom(2024), 10_000)).toEqual(take(createRandom(2024), 10_000));
  });

  it("produces different sequences for different seeds", () => {
    expect(take(createRandom(1), 10)).not.toEqual(take(createRandom(2), 10));
  });

  it("keeps every output in [0, 1) as a multiple of 2^-32", () => {
    for (const seed of [0, 7, 42, 999_999, 2 ** 31, 2 ** 32 - 1]) {
      const next = createRandom(seed);
      for (let i = 0; i < 20_000; i++) {
        const value = next();
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThan(1);
        expect(Number.isInteger(value * 2 ** 32)).toBe(true);
      }
    }
  });

  it("is roughly uniform (mean and decile coverage)", () => {
    const values = take(createRandom(42), 50_000);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.49);
    expect(mean).toBeLessThan(0.51);

    const deciles = new Array(10).fill(0);
    for (const v of values) deciles[Math.floor(v * 10)]++;
    for (const count of deciles) {
      expect(count).toBeGreaterThan(4_500);
      expect(count).toBeLessThan(5_500);
    }
  });

  it("normalizes seeds to unsigned 32-bit integers", () => {
    expect(take(createRandom(2 ** 32 + 42), 5)).toEqual(take(createRandom(42), 5));
    expect(take(createRandom(-1), 5)).toEqual(take(createRandom(2 ** 32 - 1), 5));
  });

  it("keeps generators independent of each other", () => {
    const solo = take(createRandom(42), 6);
    const a = createRandom(42);
    const b = createRandom(42);
    const interleaved = [a(), b(), a(), b(), a(), b(), a(), a(), a()];
    expect([interleaved[0], interleaved[2], interleaved[4], interleaved[6], interleaved[7], interleaved[8]]).toEqual(solo);
    expect([interleaved[1], interleaved[3], interleaved[5]]).toEqual(solo.slice(0, 3));
  });
});
