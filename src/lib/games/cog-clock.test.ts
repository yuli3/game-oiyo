import { describe, expect, it } from "vitest";
import { COG_STAGES, HUMAN_FITTERS, Peg, STAGE_COUNT, hands, neighbours, newClock, pilot, starsFor, tap, turn, type CogStage } from "./cog-clock";

const T = 60_000;
// slip more often than the players each board was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_FITTERS[0], slip: 0.4, seed }));

/**
 * A 4 × 2 board: the spring at 0 and a hand at 3 that must turn anticlockwise. Row 0 is 0 1 2 3; row 1 (shifted
 * right) is 4 5 6 7.
 */
const row: CogStage = { stage: 0, w: 4, h: 2, pegs: [Peg.Spring, Peg.Empty, Peg.Empty, Peg.Hand, Peg.Empty, Peg.Empty, Peg.Empty, Peg.Empty], want: [1], tray: 4, plan: [1, 2] };

describe("cog-clock", () => {
  it("meshes neighbouring pegs on shifted rows", () => {
    expect(neighbours(4, 2, 1).sort((a, b) => a - b)).toEqual([0, 2, 4, 5]);
    expect(neighbours(4, 2, 5).sort((a, b) => a - b)).toEqual([1, 2, 4, 6]);
  }, T);

  it("turns each gear the opposite way to the one driving it", () => {
    const c = newClock(row);
    expect(c.spin[3]).toBe(-1); // not in the train yet
    tap(c, 1);
    expect(c.spin[1]).toBe(1);
    tap(c, 2);
    expect(c.spin[2]).toBe(0);
    expect(c.spin[3]).toBe(1);
    expect(c.won).toBe(true);
    expect(starsFor(c)).toBe(3);
  }, T);

  it("jams when three gears all touch, and a jam stops every gear", () => {
    const c = newClock(row);
    tap(c, 1);
    tap(c, 5);
    expect(c.jammed).toBe(false);
    tap(c, 2); // touches 1 and 5, which touch each other
    expect(c.jammed).toBe(true);
    expect(c.won).toBe(false);
    expect(c.spin[3]).toBe(-2);
    tap(c, 5); // take it back off
    expect(c.jammed).toBe(false);
    expect(c.won).toBe(true);
  }, T);

  it("only puts gears on empty pegs, and only as many as the tray holds", () => {
    const c = newClock({ ...row, tray: 1 });
    expect(tap(c, 0)).toBe(false); // the spring
    expect(tap(c, 4)).toBe(true);
    expect(tap(c, 5)).toBe(false); // tray empty
    expect(turn(row, c.placed).jammed).toBe(false);
  }, T);

  it("has 30 boards that grow from 4 × 5 with one hand to 7 × 8 with three", () => {
    expect(COG_STAGES).toHaveLength(STAGE_COUNT);
    expect([COG_STAGES[0].w, COG_STAGES[0].h, hands(COG_STAGES[0]).length]).toEqual([4, 5, 1]);
    expect([COG_STAGES[29].w, COG_STAGES[29].h, hands(COG_STAGES[29]).length]).toEqual([7, 8, 3]);
    for (const st of COG_STAGES) {
      expect(st.tray).toBe(st.plan.length + 3);
      expect(st.pegs.filter((p) => p === Peg.Spring)).toHaveLength(1);
      expect(st.want).toHaveLength(hands(st).length);
    }
    // both ways of turning are asked for
    expect(new Set(COG_STAGES.flatMap((st) => st.want)).size).toBe(2);
  }, T);

  it("sets every hand turning its own way with the plan, for three stars", () => {
    for (const st of COG_STAGES) {
      const c = pilot(st);
      expect(c.won).toBe(true);
      expect(starsFor(c)).toBe(3);
    }
  }, T);

  it("lets a search that never sees the plan, and human-like players who slip more, finish every board", () => {
    for (const st of COG_STAGES) {
      expect(pilot(st, { mode: "search" }).won).toBe(true);
      for (const o of HUMANS) expect(pilot(st, o).won).toBe(true);
    }
  }, T);

  it("almost never finishes a board with random taps", () => {
    let wins = 0;
    for (const st of COG_STAGES) {
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) expect(pilot(st, { mode: "random", seed }).won).toBe(false);
      for (const seed of [21, 22, 23, 24]) if (pilot(st, { mode: "random", seed }).won) wins++;
    }
    expect(wins).toBeLessThanOrEqual(4);
  }, T);
});
