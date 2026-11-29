import { describe, expect, it } from "vitest";
import { HUMAN_MOWERS, LAWN_STAGES, STAGE_COUNT, battery, glide, glidePath, newLawn, pilot, solve, starsFor, type LawnStage } from "./lawn-glide";

const T = 60_000;
// more careless than the players each lawn was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_MOWERS[0], slip: 0.25, seed }));

/** A 3 × 3 ring of grass around one hedge: the mower starts top left. */
const tiny: LawnStage = { stage: 0, w: 3, h: 3, walls: [0, 0, 0, 0, 1, 0, 0, 0, 0], start: 0, par: 0, plan: [] };

describe("lawn-glide", () => {
  it("glides until a hedge or the edge stops it, mowing every square on the way", () => {
    expect(glidePath(tiny, 0, 1)).toEqual([1, 2]);
    expect(glidePath(tiny, 0, 2)).toEqual([3, 6]);
    expect(glidePath(tiny, 3, 1)).toEqual([]); // the hedge is right there
    const l = newLawn(tiny);
    expect(glide(l, 3)).toBe(-1); // can't move left: not a glide
    expect(l.moves).toBe(0);
    expect(glide(l, 1)).toBe(2);
    expect(l.at).toBe(2);
    expect(l.left).toBe(5);
  }, T);

  it("wins when the whole lawn is mowed, and stops when the battery runs out", () => {
    const plan = solve(tiny);
    expect(plan).toHaveLength(4);
    const l = newLawn({ ...tiny, par: plan!.length, plan: plan! });
    for (const d of plan!) glide(l, d);
    expect(l.won).toBe(true);
    expect(starsFor(l)).toBe(3);
    const flat = newLawn({ ...tiny, par: 1, plan: [] });
    expect(flat.battery).toBe(5);
    for (let k = 0; k < 5; k++) glide(flat, (k % 2 ? 3 : 1) as 1 | 3);
    expect(flat.over).toBe(true);
    expect(flat.won).toBe(false);
  }, T);

  it("has 30 lawns that grow from 5 × 5 to 8 × 10", () => {
    expect(LAWN_STAGES).toHaveLength(STAGE_COUNT);
    expect([LAWN_STAGES[0].w, LAWN_STAGES[0].h]).toEqual([5, 5]);
    expect([LAWN_STAGES[29].w, LAWN_STAGES[29].h]).toEqual([8, 10]);
    expect(LAWN_STAGES[29].par).toBeGreaterThan(LAWN_STAGES[0].par);
    for (const st of LAWN_STAGES) {
      expect(st.walls[st.start]).toBe(0);
      expect(st.walls.filter((v) => !v).length).toBeGreaterThanOrEqual(st.w * st.h * 0.45);
      expect(battery(st)).toBe(st.par + Math.ceil(st.par / 2) + 3);
    }
  }, T);

  it("mows every lawn with its plan in par glides, for three stars", () => {
    for (const st of LAWN_STAGES) {
      const l = pilot(st);
      expect(l.won).toBe(true);
      expect(l.moves).toBe(st.par);
      expect(starsFor(l)).toBe(3);
    }
  }, T);

  it("finds no shorter way than par for the first ten lawns", () => {
    for (const st of LAWN_STAGES.slice(0, 10)) expect(solve(st)!.length).toBe(st.par);
  }, T);

  it("lets more careless human-like players mow most lawns", () => {
    let wins = 0;
    for (const st of LAWN_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(96);
  }, T);

  it("almost never mows a lawn by gliding at random", () => {
    let wins = 0;
    for (const st of LAWN_STAGES) {
      for (const seed of [1, 2, 3, 4, 5, 6]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
      for (const seed of [21, 22, 23, 24]) if (pilot(st, { mode: "random", seed }).won) wins++;
    }
    expect(wins).toBeLessThanOrEqual(8);
  }, T);
});
