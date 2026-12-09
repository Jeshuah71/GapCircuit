import { describe, it, expect } from "vitest";
import { createRandom } from "../../src/simulation/random";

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
});

