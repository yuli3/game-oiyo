import { describe, expect, it } from "vitest";
import { layoutLabels, rectsOverlap, type LabelRequest } from "./quake-label-layout";

const area = { x: 0, y: 0, w: 360, h: 420 };

describe("quake label layout", () => {
  it("never overlaps labels around a crowded epicenter", () => {
    const req: LabelRequest[] = Array.from({ length: 16 }, (_, i) => ({
      id: String(i),
      x: 180 + ((i * 37) % 60),
      y: 200 + ((i * 53) % 70),
      r: 4,
      w: 44,
      h: 16,
      required: i < 2,
    }));
    const placed = [...layoutLabels(req, area, [], 4)];
    expect(placed.map(([id]) => id)).toEqual(expect.arrayContaining(["0", "1"]));
    placed.forEach(([, a], i) => placed.slice(i + 1).forEach(([, b]) => expect(rectsOverlap(a, b)).toBe(false)));
  });

  it("keeps labels inside the map, flips at the right edge, and drops only optional ones", () => {
    const wall = [{ x: 0, y: 0, w: 360, h: 420 }];
    const q = { id: "a", x: 350, y: 100, r: 4, w: 50, h: 16 };
    expect(layoutLabels([q], area, [], 4).get("a")!.x).toBeLessThan(300);
    expect(layoutLabels([q], area, wall, 4).size).toBe(0);
    expect(layoutLabels([{ ...q, required: true }], area, wall, 4).size).toBe(1);
  });
});
