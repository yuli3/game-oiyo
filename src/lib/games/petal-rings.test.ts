import { describe, expect, it } from "vitest";
import { HUMAN_TURNERS, PETAL_STAGES, STAGE_COUNT, limitFor, lined, newFlower, petal, pilot, solve, starsFor, tap, type PetalStage } from "./petal-rings";

const T = 60_000;
// more careless than the players each flower was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_TURNERS[0], slip: 0.25, seed }));

/** Two rings of four petals (red, red, blue, green); tapping the inner one drags the outer one back a petal. */
const tied: PetalStage = { stage: 0, k: 4, pattern: [0, 0, 1, 2], period: 4, links: [[1, -1], [0, 1]], start: [0, 1], par: 0, plan: [] };

describe("petal-rings", () => {
  it("turns a ring a petal clockwise, and the rings tied to it with it", () => {
    const f = newFlower(tied);
    expect(petal(tied, f.turn, 1, 1)).toBe(0); // the outer ring sits one petal on
    expect(f.won).toBe(false);
    tap(f, 0); // inner +1, outer −1: now both at 1
    expect(f.turn).toEqual([1, 0]);
    tap(f, 1);
    expect(f.turn).toEqual([1, 1]);
    expect(lined(tied, f.turn)).toBe(true);
    expect(f.won).toBe(true);
  }, T);

  it("finds the fewest taps, and stops at the tap limit", () => {
    expect(solve(tied)).toEqual([0, 1]); // the inner ring (dragging the outer back), then the outer
    const f = newFlower({ ...tied, par: 1 });
    expect(f.limit).toBe(6);
    expect(limitFor({ ...tied, par: 1 })).toBe(6);
    for (let k = 0; k < 6; k++) if (!f.over) tap(f, 0);
    expect(f.over).toBe(true);
  }, T);

  it("has 30 flowers that grow from three rings of six petals to five of eight, more tightly tied", () => {
    expect(PETAL_STAGES).toHaveLength(STAGE_COUNT);
    expect([PETAL_STAGES[0].start.length, PETAL_STAGES[0].k]).toEqual([3, 6]);
    expect([PETAL_STAGES[29].start.length, PETAL_STAGES[29].k]).toEqual([5, 8]);
    // the first flowers' rings turn on their own
    expect(PETAL_STAGES[0].links.every((row, r) => row.every((d, j) => d === (j === r ? 1 : 0)))).toBe(true);
    expect(PETAL_STAGES.slice(15).some((st) => st.links.some((row) => row.includes(-1)))).toBe(true);
    for (const st of PETAL_STAGES) expect(st.period).toBe(st.k);
  }, T);

  it("lines up every flower with its plan in par taps, which no search can beat, for three stars", () => {
    for (const st of PETAL_STAGES) {
      const f = pilot(st);
      expect(f.won).toBe(true);
      expect(f.moves).toBe(st.par);
      expect(solve(st)).toHaveLength(st.par);
      expect(starsFor(f)).toBe(3);
    }
  }, T);

  it("lets more careless human-like players line up most flowers", () => {
    let wins = 0;
    for (const st of PETAL_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(96);
  }, T);

  it("almost never lines up a flower by tapping at random after the first few", () => {
    let wins = 0;
    for (const st of PETAL_STAGES.slice(5)) for (const seed of [21, 22, 23, 24, 25, 26, 27, 28]) if (pilot(st, { mode: "random", seed }).won) wins++;
    expect(wins).toBeLessThanOrEqual(20); // of 200
  }, T);
});
