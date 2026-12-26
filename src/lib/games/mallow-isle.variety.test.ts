// The terrain and goal checks again on a reshaped island with a turned starting garden (stage-variety). The grid and
// bot checks name fixed cells of the original island, so they stay on it.
import { describe, expect, it, vi } from "vitest";

vi.mock("./mallow-isle", async (importOriginal) => {
  const m = await importOriginal<typeof import("./mallow-isle")>();
  return { ...m, createIslandTerrain: (v = 7919) => m.createIslandTerrain(v), createDefaultMallowSave: (v = 7919) => m.createDefaultMallowSave(v) };
});

const m = await import("./mallow-isle");

describe("mallow-isle variety", () => {
  it("keeps the original island for variant 0 and reshapes others", () => {
    const base = m.createIslandTerrain(0);
    const looks = new Set([101, 7919, 31337, 104729].map((v) => m.createIslandTerrain(v).join()));
    expect(looks.size).toBe(4);
    expect(looks.has(base.join())).toBe(false);
  });
  it("keeps every starting decoration on the island, away from the shore", () => {
    for (const v of [101, 7919, 31337, 104729, 55, 2_147_483]) {
      const save = m.createDefaultMallowSave(v);
      expect(save.decorations).toHaveLength(7);
      for (const d of save.decorations) {
        expect(Math.hypot(d.x, d.z)).toBeLessThan(m.ISLAND_RADIUS - 3);
        expect(m.sampleTerrainHeight(save.heights, d.x, d.z)).toBeGreaterThan(0.3);
      }
    }
  });
});

await import("./mallow-isle.test");
await import("./mallow-isle-goals.test");
