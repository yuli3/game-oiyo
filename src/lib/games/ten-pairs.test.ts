import { describe, expect, it } from "vitest";
import { HUMAN_PAIRERS, STAGE_COUNT, TEN_STAGES, allPairs, canPair, layout, newGrid, pair, pilot, starsFor, undo, type TenStage } from "./ten-pairs";

const T = 60_000;
// hastier than the players each grid was built against
const HUMANS = [11, 12, 13, 14].map((seed) => ({ ...HUMAN_PAIRERS[0], hasty: 0.4, seed }));

/**
 * A 3 × 3 grid:
 *   1 2 3
 *   9 5 7
 *   4 5 8
 */
const small: TenStage = { stage: 0, w: 3, digits: [1, 2, 3, 9, 5, 7, 4, 5, 8], plan: [] };

describe("ten-pairs", () => {
  it("pairs digits that match or make ten, along a clear row, column or diagonal", () => {
    const g = newGrid(small);
    expect(canPair(g, 0, 3)).toBe(true); // 1 + 9, down a column
    expect(canPair(g, 4, 7)).toBe(true); // 5 and 5, down a column
    expect(canPair(g, 2, 5)).toBe(true); // 3 + 7, down a column
    expect(canPair(g, 1, 7)).toBe(false); // 2 and 5 don't match
    expect(canPair(g, 2, 6)).toBe(false); // 3 + 4 isn't ten
    expect(canPair(g, 1, 8)).toBe(false); // 2 + 8, but not in a line and not next in reading order
    // a diagonal: 1 at the top left, 9 at the bottom right, once the 5 between them is crossed out
    const d = newGrid({ stage: 0, w: 3, digits: [1, 2, 3, 4, 5, 6, 7, 5, 9], plan: [] });
    expect(canPair(d, 0, 8)).toBe(false);
    pair(d, 4, 7);
    expect(canPair(d, 0, 8)).toBe(true);
  }, T);

  it("crosses out a pair, takes away a crossed-out row, and undoes", () => {
    const g = newGrid({ stage: 0, w: 2, digits: [1, 9, 3, 7, 6, 4], plan: [] });
    expect(pair(g, 0, 1)).toBe(true);
    // the first row is gone, so the rest move up
    expect(layout(g)[2]).toEqual([0, 0]);
    expect(undo(g)).toBe(true);
    expect(g.undos).toBe(1);
    expect(layout(g)[2]).toEqual([1, 0]);
    pair(g, 0, 1);
    pair(g, 2, 3);
    expect(canPair(g, 1, 4)).toBe(false); // crossed out already
    expect(pair(g, 4, 5)).toBe(true);
    expect(g.won).toBe(true);
    expect(starsFor(g)).toBe(3);
  }, T);

  it("pairs across a gap of crossed-out squares in reading order, wrapping to the next row", () => {
    const g = newGrid({ stage: 0, w: 3, digits: [2, 1, 9, 8, 6, 4], plan: [] });
    pair(g, 1, 2);
    expect(canPair(g, 0, 3)).toBe(true); // 2, (gone, gone), 8: next to each other in reading order
    expect(allPairs(g)).toContainEqual([4, 5]);
  }, T);

  it("has 30 grids from 5 × 4 to 9 × 6", () => {
    expect(TEN_STAGES).toHaveLength(STAGE_COUNT);
    expect([TEN_STAGES[0].w, TEN_STAGES[0].digits.length]).toEqual([5, 20]);
    expect([TEN_STAGES[29].w, TEN_STAGES[29].digits.length]).toEqual([9, 54]);
    for (const st of TEN_STAGES) {
      expect(st.plan).toHaveLength(st.digits.length / 2);
      expect(st.digits.every((d) => d >= 1 && d <= 9)).toBe(true);
    }
  }, T);

  it("clears every grid with its plan and no undo, for three stars", () => {
    for (const st of TEN_STAGES) {
      const g = pilot(st);
      expect(g.won).toBe(true);
      expect(starsFor(g)).toBe(3);
    }
  }, T);

  // hasty human-like players, ten grids at a time so each part stays quick
  for (const from of [0, 10, 20]) {
    it(`lets hastier human-like players clear most grids in stages ${from + 1}–${from + 10}`, () => {
      let wins = 0;
      for (const st of TEN_STAGES.slice(from, from + 10)) for (const o of HUMANS) if (pilot(st, o).won) wins++;
      expect(wins).toBeGreaterThanOrEqual(30);
    }, T);
  }

  it("leaves random players without undo stuck on most grids", () => {
    let wins = 0;
    for (const st of TEN_STAGES) for (const seed of [41, 42, 43, 44, 45, 46, 47, 48]) if (pilot(st, { mode: "random", seed }).won) wins++;
    expect(wins).toBeLessThanOrEqual(48); // at most one in five
  }, T);
});
