import { describe, expect, it } from "vitest";
import { DT, FIZZ_STAGES, HEARTS, HUMAN_POURERS, SLIDE, STAGE_COUNT, newBar, pilot, planCup, pourFor, press, starsFor, step, type Cup, type FizzStage } from "./fizz-fill";

const T = 60_000;
// a little less steady than the pourers each stage was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_POURERS[0], timing: 6, seed }));

const calm: Cup = { drink: 0, line: 0.6, tol: 0.06, rate: 0.4, foamy: 0.2, settle: 1.6, lag: 5 };
const bar = (cups: Cup[]): FizzStage => ({ stage: 0, cups, plan: cups.map((c) => planCup(c)!) });

/** Steps a bar until the glass is under the tap. */
function ready(b: ReturnType<typeof newBar>) {
  for (let k = 0; k < SLIDE; k++) step(b);
  expect(b.phase).toBe("ready");
}

describe("fizz-fill", () => {
  it("pours drink and foam while held, drips on a moment, and the foam settles back", () => {
    const b = newBar(bar([calm]));
    press(b, true); // nothing under the tap yet
    expect(b.holding).toBe(false);
    ready(b);
    press(b, true);
    for (let k = 0; k < 60; k++) step(b);
    expect(b.liquid).toBeGreaterThan(0.12);
    expect(b.foam).toBeGreaterThan(0.05);
    press(b, false);
    expect(b.drip).toBe(5);
    const at = b.liquid;
    for (let k = 0; k < 5; k++) step(b);
    expect(b.drip).toBe(0);
    expect(b.liquid - at).toBeGreaterThan(5 * 0.4 * 0.8 * DT * 0.99);
    const foam = b.foam;
    for (let k = 0; k < 120; k++) step(b);
    expect(b.foam).toBeLessThan(foam / 3);
  }, T);

  it("serves a glass settled in the band, and tops up one that's short", () => {
    const st = bar([calm]);
    const b = newBar(st);
    ready(b);
    const t = pourFor(calm, 0, 0, 0.45); // short on purpose
    press(b, true);
    for (let k = 0; k < t; k++) step(b);
    press(b, false);
    for (let k = 0; k < 900; k++) step(b);
    expect(b.phase).toBe("ready"); // still short: waits for more
    const more = pourFor(calm, b.liquid, b.foam, calm.line);
    press(b, true);
    for (let k = 0; k < more; k++) step(b);
    press(b, false);
    for (let k = 0; k < 900 && b.phase === "ready"; k++) step(b);
    expect(b.last).toBe("good");
    for (let k = 0; k < 100; k++) step(b);
    expect(b.won).toBe(true);
    expect(starsFor(b)).toBe(3);
  }, T);

  it("costs a heart for an overfill or a spill and starts the glass again; three and it's over", () => {
    const b = newBar(bar([{ ...calm, foamy: 0.55 }]));
    for (let h = 0; h < HEARTS; h++) {
      ready(b);
      press(b, true);
      for (let k = 0; k < 2000 && b.phase === "ready"; k++) step(b);
      expect(["over", "spill"]).toContain(b.last);
    }
    expect(b.over).toBe(true);
    expect(b.won).toBe(false);
  }, T);

  it("has 30 stages from two glasses to five, fizzier and tighter later", () => {
    expect(FIZZ_STAGES).toHaveLength(STAGE_COUNT);
    expect(FIZZ_STAGES[0].cups).toHaveLength(2);
    expect(FIZZ_STAGES[29].cups).toHaveLength(5);
    expect(FIZZ_STAGES[29].cups[0].tol).toBeLessThan(FIZZ_STAGES[0].cups[0].tol);
    // some late glasses are too fizzy for one pour
    expect(FIZZ_STAGES.slice(20).some((st) => st.plan.some((p) => p.length > 1))).toBe(true);
  }, T);

  it("fills every stage with its planned pours, no spill, for three stars", () => {
    for (const st of FIZZ_STAGES) {
      const b = pilot(st);
      expect(b.won).toBe(true);
      expect(starsFor(b)).toBe(3);
    }
  }, T);

  it("lets less steady human-like pourers clear most stages", () => {
    let wins = 0;
    for (const st of FIZZ_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(100);
  }, T);

  it("never clears a stage with random presses", () => {
    for (const st of FIZZ_STAGES) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 21, 22]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
