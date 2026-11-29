import { describe, expect, it } from "vitest";
import { CX, CY, HEARTS, HUMAN_CUTTERS, SLICE_STAGES, STAGE_COUNT, area, cut, cutAt, hitsTopping, newBoard, pilot, points, splitShare, starsFor, type SliceStage } from "./fair-slice";

const T = 60_000;
// a little shakier than the cutters each stage was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_CUTTERS[0], offset: 9, seed }));

const square = [100, 220, 260, 220, 260, 380, 100, 380];

describe("fair-slice", () => {
  it("measures the smaller side of a straight cut", () => {
    expect(area(points(square))).toBe(160 * 160);
    expect(splitShare(square, [180, 0], [180, 600])).toBeCloseTo(0.5, 6);
    expect(splitShare(square, [140, 0], [140, 600])).toBeCloseTo(0.25, 6);
    expect(splitShare(square, [100, 220], [260, 380])).toBeCloseTo(0.5, 6); // the diagonal
    expect(splitShare(square, [0, 10], [600, 10])).toBe(0); // misses
  }, T);

  it("finds the cut that leaves a share at any angle", () => {
    for (const share of [0.5, 1 / 3, 0.25]) for (const th of [0, 0.4, 1.3]) {
      const c = cutAt(square, share, th)!;
      expect(splitShare(square, [c[0], c[1]], [c[2], c[3]])).toBeCloseTo(share, 2);
    }
  }, T);

  it("passes a cut inside the band, and costs a heart for one outside it or through a cherry", () => {
    const st: SliceStage = { stage: 0, tol: 0.05, rounds: [{ shape: square, food: 0, share: 0.5, toppings: [150, 260, 9], plan: [180, 90, 180, 510] }] };
    const b = newBoard(st);
    expect(cut(b, [0, 10], [600, 10])).toBe(false); // missed the food: nothing happens
    cut(b, [140, 0], [140, 600]); // a quarter
    expect(b.last).toBe("off");
    expect(b.hearts).toBe(HEARTS - 1);
    expect(hitsTopping(st.rounds[0].toppings, [150, 0], [150, 600])).toBe(true);
    const tilted = cutAt(square, 0.5, 1.2)!; // a fair cut, but it runs through the cherry
    if (hitsTopping(st.rounds[0].toppings, [tilted[0], tilted[1]], [tilted[2], tilted[3]])) {
      cut(b, [tilted[0], tilted[1]], [tilted[2], tilted[3]]);
      expect(b.last).toBe("cherry");
    }
    const c = newBoard(st);
    cut(c, [180, 90], [180, 510]);
    expect(c.won).toBe(true);
    expect(starsFor(c)).toBe(3);
    expect(CX).toBe(180);
    expect(CY).toBe(300);
  }, T);

  it("has 30 stages from three halves to five cuts of halves, thirds and quarters, with cherries later", () => {
    expect(SLICE_STAGES).toHaveLength(STAGE_COUNT);
    expect(SLICE_STAGES[0].rounds).toHaveLength(3);
    expect(SLICE_STAGES[29].rounds).toHaveLength(5);
    expect(SLICE_STAGES[0].rounds.every((r) => r.share === 0.5 && !r.toppings.length)).toBe(true);
    expect(new Set(SLICE_STAGES.slice(18).flatMap((st) => st.rounds.map((r) => r.share))).size).toBe(3);
    expect(SLICE_STAGES[29].tol).toBeLessThan(SLICE_STAGES[0].tol);
  }, T);

  it("clears every stage with its planned cuts, for three stars", () => {
    for (const st of SLICE_STAGES) {
      const b = pilot(st);
      expect(b.won).toBe(true);
      expect(starsFor(b)).toBe(3);
    }
  }, T);

  it("lets shakier human-like cutters clear nearly every stage", () => {
    let wins = 0;
    for (const st of SLICE_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(108);
  }, T);

  it("never clears a stage with random cuts", () => {
    for (const st of SLICE_STAGES) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 21, 22]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
