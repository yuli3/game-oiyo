import { describe, expect, it } from "vitest";
import { HUMAN_HANGERS, MOBILE_STAGES, STAGE_COUNT, hang, hooksOf, newMobile, pick, pilot, solve, starsFor, torque, weightBelow, type MobileStage } from "./candy-mobile";

const T = 60_000;
// more wrong hooks first than the players each mobile was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_HANGERS[0], slip: 0.4, seed }));

/** One stick with hooks at −2 −1 1 2, and a sub-stick (−1, 1) hanging at −2. */
const twoTier: MobileStage = {
  stage: 0,
  sticks: [{ hooks: [-2, -1, 1, 2], parent: -1, at: 0 }, { hooks: [-1, 1], parent: 0, at: -2 }],
  fixed: [],
  tray: [1, 1, 4],
  plan: [],
};

describe("candy-mobile", () => {
  it("weighs a stick by distance × weight, a hanging stick counting as everything below it", () => {
    const m = newMobile(twoTier);
    const hooks = hooksOf(twoTier);
    expect(hooks.map((h) => [h.stick, h.d, h.child])).toEqual([[0, -2, 1], [0, -1, -1], [0, 1, -1], [0, 2, -1], [1, -1, -1], [1, 1, -1]]);
    pick(m, 0);
    hang(m, 4);
    pick(m, 1);
    hang(m, 5);
    expect(weightBelow(m, 1)).toBe(2);
    expect(torque(m, 1)).toBe(0);
    expect(torque(m, 0)).toBe(-4); // the sub-stick's 2 at −2
    pick(m, 2);
    hang(m, 2); // 4 at +1
    expect(torque(m, 0)).toBe(0);
    expect(m.won).toBe(true);
    expect(starsFor(m)).toBe(3);
  }, T);

  it("can't hang on a hook a stick hangs from, and takes a candy back when its hook is tapped", () => {
    const m = newMobile(twoTier);
    pick(m, 2);
    expect(hang(m, 0)).toBe(false);
    expect(hang(m, 3)).toBe(true);
    expect(m.used[2]).toBe(true);
    expect(hang(m, 3)).toBe(true); // nothing held: back to the tray
    expect(m.used[2]).toBe(false);
    expect(m.on[3]).toBe(0);
  }, T);

  it("finds every way to hang a small mobile level", () => {
    // 1 and 1 on the sub-stick, 4 at +1 — or 4 nowhere else works
    expect(solve(twoTier, 10)).toHaveLength(1);
  }, T);

  it("has 30 mobiles that grow from one stick to three", () => {
    expect(MOBILE_STAGES).toHaveLength(STAGE_COUNT);
    expect(MOBILE_STAGES[0].sticks).toHaveLength(1);
    expect(MOBILE_STAGES[29].sticks).toHaveLength(3);
    expect(MOBILE_STAGES[29].tray.length).toBeGreaterThan(MOBILE_STAGES[0].tray.length);
    for (const st of MOBILE_STAGES) expect(st.plan).toHaveLength(st.tray.length);
  }, T);

  it("hangs every mobile level with its plan, one move a candy, for three stars", () => {
    for (const st of MOBILE_STAGES) {
      const m = pilot(st);
      expect(m.won).toBe(true);
      expect(m.moves).toBe(st.tray.length);
      expect(starsFor(m)).toBe(3);
    }
  }, T);

  it("lets a search that never sees the plan, and human-like players who slip more, level every mobile", () => {
    for (const st of MOBILE_STAGES) {
      expect(pilot(st, { mode: "search" }).won).toBe(true);
      for (const o of HUMANS) expect(pilot(st, o).won).toBe(true);
    }
  }, T);

  it("never levels a mobile with random taps", () => {
    for (const st of MOBILE_STAGES) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
