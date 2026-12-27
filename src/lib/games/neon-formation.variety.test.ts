// stage-variety: each run gets its own formation shape, warden spot and dive order, with the same ship count.
import { describe, expect, it } from "vitest";
import { formationSlots, shouldDive } from "./neon-formation";

describe("neon-formation variety", () => {
  it("keeps the ship count and warden count of the original wave", () => {
    for (let wave = 1; wave <= 21; wave++) {
      const base = formationSlots(wave);
      for (const v of [7919, 104729, 31337, 2_147_483]) {
        const slots = formationSlots(wave, v);
        expect(slots).toHaveLength(base.length);
        expect(slots.filter((s) => s.kind === "warden")).toHaveLength(4);
        expect(slots.filter((s) => s.kind === "stinger")).toHaveLength(base.filter((s) => s.kind === "stinger").length);
        for (const s of slots) expect(s.y).toBeGreaterThan(-1.5);
      }
    }
  });
  it("gives different runs different shapes", () => {
    const shapes = new Set(Array.from({ length: 40 }, (_, k) => JSON.stringify(formationSlots(4, 101 + k * 37).map((s) => [s.y, s.kind]))));
    expect(shapes.size).toBeGreaterThanOrEqual(6);
  });
  it("still sends every group of ships diving", () => {
    for (const v of [0, 7919, 31337]) {
      for (let wave = 1; wave <= 12; wave++) {
        const dived = new Set<number>();
        for (let t = 2.1; t < 40; t += 0.25) for (let i = 0; i < 40; i++) if (shouldDive(wave, t, i, v)) dived.add(i);
        expect(dived.size).toBe(40);
      }
    }
  });
});
