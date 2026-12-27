// stage-variety: a forged night for each stage is won in exactly that stage's shortest night, by one line only,
// like the hand-made ones (museum-night.test.ts checks those with its SOLUTIONS table).
import { describe, expect, it } from "vitest";
import { ACTS, PUZZLE_COUNT, PUZZLE_PAR, createNight, playerAt, seedForPuzzle, stepNight, type NightState } from "./museum-night";
import { shortestWins } from "./variety-search";

const solve = (start: NightState) => shortestWins(start, ACTS, stepNight, (s) => `${playerAt(s.seats)}:${s.phase}`, (s) => s.status);

describe("museum-night forged nights", () => {
  it("the par table matches the hand-made stages", () => {
    expect(PUZZLE_PAR).toHaveLength(PUZZLE_COUNT);
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const r = solve(createNight(seedForPuzzle(i)));
      expect(r.length).toBe(PUZZLE_PAR[i]);
      expect(r.ways).toBe(1);
    }
  });
  it("forges a new night with the same shortest night and a single shortest line", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const seen = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483, 55, 9_001, 65_537]) {
        const night = createNight(seedForPuzzle(i), v);
        seen.add(JSON.stringify([night.seats, night.goal, night.camera, night.visitors]));
        expect(night.puzzleId).toBe(createNight(seedForPuzzle(i)).puzzleId);
        const r = solve(night);
        expect(r.length).toBe(PUZZLE_PAR[i]);
        expect(r.ways).toBe(1);
        expect((r.example ?? []).reduce((s, a) => stepNight(s, a), night).status).toBe("win");
      }
      expect(seen.size).toBeGreaterThanOrEqual(4);
    }
  });
});
