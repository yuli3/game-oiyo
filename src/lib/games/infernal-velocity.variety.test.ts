// stage-variety: each run shuffles where brutes and wraiths fall in a wave and turns the spawn spiral.
import { describe, expect, it } from "vitest";
import { demonForSpawn, spawnAngle, waveBudget } from "./infernal-velocity";

const count = (wave: number, v: number) => {
  const c = { crawler: 0, brute: 0, wraith: 0 };
  for (let i = 0; i < waveBudget(wave); i++) c[demonForSpawn(wave, i, v)]++;
  return c;
};

describe("infernal-velocity variety", () => {
  it("keeps roughly the same mix of demons per wave", () => {
    for (let wave = 1; wave <= 21; wave++) {
      const base = count(wave, 0);
      for (const v of [7919, 31337, 104729]) {
        const c = count(wave, v);
        expect(Math.abs(c.brute - base.brute)).toBeLessThanOrEqual(1);
        expect(Math.abs(c.wraith - base.wraith)).toBeLessThanOrEqual(1);
        if (wave < 2) expect(c.crawler).toBe(waveBudget(wave));
        if (wave < 3) expect(c.brute).toBe(0);
      }
    }
  });
  it("changes the order and the spawn directions between runs", () => {
    const orders = new Set(Array.from({ length: 20 }, (_, k) => Array.from({ length: waveBudget(6) }, (_, i) => demonForSpawn(6, i, 101 + k * 37)).join()));
    expect(orders.size).toBeGreaterThan(5);
    expect(spawnAngle(3, 2, 7919)).not.toBeCloseTo(spawnAngle(3, 2, 0));
    expect(spawnAngle(3, 2, 0)).toBeCloseTo((3 * 2.399 + 2) % (Math.PI * 2));
  });
});
