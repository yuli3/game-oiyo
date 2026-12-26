// stage-variety: a new game opens on the starter town mirrored or turned, with the same lots and roads.
import { describe, expect, it, vi } from "vitest";
import { createStarterCity, GRID_SIZE } from "./isometric-city";

const census = (variant: number) => {
  const c: Record<string, number> = {};
  for (const cell of createStarterCity(variant).cells) c[`${cell.kind}:${cell.level}`] = (c[`${cell.kind}:${cell.level}`] ?? 0) + 1;
  return c;
};

describe("isometric-city variety", () => {
  it("keeps every lot and road, only moved", () => {
    for (let v = 1; v < 8; v++) {
      expect(census(v)).toEqual(census(0));
      expect(createStarterCity(v).cells).toHaveLength(GRID_SIZE * GRID_SIZE);
      createStarterCity(v).cells.forEach((cell, i) => { expect(cell.x).toBe(i % GRID_SIZE); expect(cell.z).toBe(Math.floor(i / GRID_SIZE)); });
    }
  });
  it("gives eight different layouts", () => {
    const looks = new Set(Array.from({ length: 8 }, (_, v) => createStarterCity(v).cells.map((c) => c.kind[0]).join("")));
    expect(looks.size).toBe(8);
  });
});

// The goal checks again on a turned town (the placement checks name fixed cells, so they stay on the original).
vi.mock("./isometric-city", async (importOriginal) => {
  const m = await importOriginal<typeof import("./isometric-city")>();
  return { ...m, createStarterCity: (v = 5) => m.createStarterCity(v) };
});
await import("./isometric-city-goals.test");
