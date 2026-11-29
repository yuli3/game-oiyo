import { describe, expect, it } from "vitest";
import { FALL, HEARTS, HUMAN_BUILDERS, STAGE_COUNT, STRETCH_STAGES, WALK, landing, newRun, pilot, planGap, press, starsFor, step, towerLeft, type StretchStage } from "./stretch-bridge";

const T = 60_000;
// a little worse at judging length than the players each stage was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_BUILDERS[0], judge: 0.09, seed }));

const one: StretchStage = { stage: 0, grow: 2, gaps: [{ dist: 100, width: 40, sway: 0, speed: 0 }], plan: [] };

describe("stretch-bridge", () => {
  it("grows the stick while held, tips it on let-go, and lands its tip on the tower", () => {
    const r = newRun(one);
    press(r, true);
    for (let k = 0; k < 60; k++) step(r);
    expect(r.stick).toBe(120);
    press(r, false);
    for (let k = 0; k < FALL; k++) step(r);
    expect(r.last).toBe("perfect"); // the middle is at 120
    expect(r.phase).toBe("walk");
    for (let k = 0; k < WALK; k++) step(r);
    expect(r.won).toBe(true);
    expect(starsFor(r)).toBe(3);
  }, T);

  it("tumbles a short or long stick, costs a heart and tries the gap again", () => {
    const r = newRun(one);
    for (const ticks of [20, 90, 30]) {
      press(r, true);
      for (let k = 0; k < ticks; k++) step(r);
      press(r, false);
      for (let k = 0; k < FALL + WALK; k++) step(r);
    }
    expect(r.falls).toBe(HEARTS);
    expect(r.over).toBe(true);
    expect(r.won).toBe(false);
  }, T);

  it("plans a let-go that lands in the middle, and waits out a sliding tower", () => {
    expect(planGap(one, one.gaps[0])).toEqual([0, 60]);
    const g = { dist: 100, width: 30, sway: 20, speed: 0.03 };
    const [d, u] = planGap(one, g)!;
    expect(Math.abs(landing(one, g, d, u))).toBeLessThanOrEqual(4);
    expect(towerLeft(g, 0)).toBe(100);
  }, T);

  it("has 30 stages from 4 gaps to 12, narrower and with sliding towers later", () => {
    expect(STRETCH_STAGES).toHaveLength(STAGE_COUNT);
    expect(STRETCH_STAGES[0].gaps).toHaveLength(4);
    expect(STRETCH_STAGES[29].gaps).toHaveLength(12);
    expect(STRETCH_STAGES.slice(0, 14).every((st) => st.gaps.every((g) => !g.sway))).toBe(true);
    expect(STRETCH_STAGES.slice(20).some((st) => st.gaps.some((g) => g.sway))).toBe(true);
  }, T);

  it("crosses every stage with its plan, no fall, for three stars", () => {
    for (const st of STRETCH_STAGES) {
      const r = pilot(st);
      expect(r.won).toBe(true);
      expect(starsFor(r)).toBe(3);
    }
  }, T);

  it("lets human-like players who misjudge more cross nearly every stage", () => {
    let wins = 0;
    for (const st of STRETCH_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(108);
  }, T);

  it("almost never crosses a stage with random holds", () => {
    let wins = 0;
    for (const st of STRETCH_STAGES) {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
      for (const seed of [21, 22, 23, 24]) if (pilot(st, { mode: "random", seed }).won) wins++;
    }
    expect(wins).toBeLessThanOrEqual(4);
  }, T);
});
