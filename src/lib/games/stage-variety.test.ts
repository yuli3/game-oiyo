import { describe, expect, it } from "vitest";
import { freshVariant, mixSeed, sampleVariants } from "./stage-variety";

describe("stage-variety", () => {
  it("variant 0 keeps the original seed", () => {
    expect(mixSeed(9100, 0)).toBe(9100);
  });

  it("other variants give spread-out positive seeds", () => {
    const seeds = new Set(sampleVariants(200).map((v) => mixSeed(9100, v)));
    expect(seeds.size).toBeGreaterThan(195);
    for (const s of seeds) {
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThanOrEqual(2_000_000);
    }
  });

  it("fresh variants are never 0 and rarely repeat", () => {
    const vs = new Set(Array.from({ length: 50 }, freshVariant));
    expect(vs.has(0)).toBe(false);
    expect(vs.size).toBeGreaterThan(45);
  });
});
