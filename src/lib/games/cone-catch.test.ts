import { describe, expect, it } from "vitest";
import { CATCH_R, CATCH_Y, CHILLI, CONE_STAGES, CONE_V, DROP_Y, DT, HEARTS, HUMAN_CATCHERS, STAGE_COUNT, W, fallTicks, newParlour, pilot, starsFor, steer, step, type ConeStage } from "./cone-catch";

const T = 60_000;
// later and less steady than the players each stage was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_CATCHERS[0], react: 36, aim: 14, seed }));

const one = (drops: ConeStage["drops"], order: number[]): ConeStage => ({ stage: 0, fall: 240, flavours: 3, order, drops, plan: [], needs: [] });

describe("cone-catch", () => {
  it("slides the cone toward the finger at its own speed", () => {
    const p = newParlour(one([{ tick: 5000, x: 40, f: 0 }], [0])); // a far-off drop keeps the machine running
    steer(p, W / 2 + 100);
    step(p);
    expect(p.x).toBeCloseTo(W / 2 + CONE_V * DT, 6);
    for (let k = 0; k < 120; k++) step(p);
    expect(p.x).toBe(W / 2 + 100);
  }, T);

  it("stacks the scoop the order wants, and costs a heart for the wrong flavour or a chilli", () => {
    const st = one([{ tick: 1, x: W / 2, f: 1 }, { tick: 30, x: W / 2, f: 0 }, { tick: 60, x: W / 2, f: CHILLI }, { tick: 90, x: W / 2, f: 1 }], [0, 1]);
    const p = newParlour(st);
    const ft = fallTicks(st);
    expect(ft).toBe(Math.ceil(((CATCH_Y - DROP_Y) / 240) * 120));
    for (let k = 0; k < 90 + ft + 2 && !p.over; k++) step(p);
    expect(p.got).toBe(2);
    expect(p.lost).toBe(2); // the first 1 came too early, and the chilli
    expect(p.hearts).toBe(HEARTS - 2);
    expect(p.won).toBe(true);
    expect(starsFor(p)).toBe(1);
  }, T);

  it("misses a scoop that lands out of reach, and ends when the machine runs dry", () => {
    const p = newParlour(one([{ tick: 1, x: W / 2 + CATCH_R + 10, f: 0 }], [0]));
    for (let k = 0; k < 400 && !p.over; k++) step(p);
    expect(p.over).toBe(true);
    expect(p.won).toBe(false);
    expect(p.lost).toBe(0);
  }, T);

  it("has 30 stages with longer orders, more flavours and faster scoops later", () => {
    expect(CONE_STAGES).toHaveLength(STAGE_COUNT);
    expect(CONE_STAGES[0].order).toHaveLength(3);
    expect(CONE_STAGES[29].order).toHaveLength(9);
    expect(CONE_STAGES[29].flavours).toBe(5);
    expect(CONE_STAGES[29].fall).toBeGreaterThan(CONE_STAGES[0].fall);
    expect(CONE_STAGES.slice(6).some((st) => st.drops.some((d) => d.f === CHILLI))).toBe(true);
    for (const st of CONE_STAGES) st.needs.forEach((i, k) => expect(st.drops[i].f).toBe(st.order[k]));
  }, T);

  it("fills every order along the planned cone, no heart lost, for three stars", () => {
    for (const st of CONE_STAGES) {
      const p = pilot(st);
      expect(p.won).toBe(true);
      expect(starsFor(p)).toBe(3);
    }
  }, T);

  it("lets later, less steady human-like players fill most orders", () => {
    let wins = 0;
    for (const st of CONE_STAGES) for (const o of HUMANS) if (pilot(st, o).won) wins++;
    expect(wins).toBeGreaterThanOrEqual(100);
  }, T);

  it("never fills an order with a random finger", () => {
    for (const st of CONE_STAGES) for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 21, 22]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
  }, T);
});
