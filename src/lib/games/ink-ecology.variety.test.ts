// stage-variety: a forged pond for each stage is won in exactly that stage's shortest season, by one line only,
// like the hand-made ones (ink-ecology.test.ts checks those with its SOLUTIONS table).
import { describe, expect, it } from "vitest";
import { ACTS, PUZZLE_COUNT, PUZZLE_PAR, createPond, seedForPuzzle, stepPond, type PondState } from "./ink-ecology";
import { shortestWins } from "./variety-search";

const solve = (start: PondState) => shortestWins(start, ACTS, stepPond, (s) => s.cells.join(""), (s) => s.status);

describe("ink-ecology forged ponds", () => {
  it("the par table matches the hand-made stages", () => {
    expect(PUZZLE_PAR).toHaveLength(PUZZLE_COUNT);
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const r = solve(createPond(seedForPuzzle(i)));
      expect(r.length).toBe(PUZZLE_PAR[i]);
      expect(r.ways).toBe(1);
    }
  });
  it("forges a new pond with the same shortest season and a single shortest line", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const seen = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483]) {
        const pond = createPond(seedForPuzzle(i), v);
        seen.add(pond.cells.join("") + pond.goal.join(""));
        expect(pond.puzzleId).toBe(createPond(seedForPuzzle(i)).puzzleId);
        const r = solve(pond);
        expect(r.length).toBe(PUZZLE_PAR[i]);
        expect(r.ways).toBe(1);
        const end = (r.example ?? []).reduce((s, a) => stepPond(s, a), pond);
        expect(end.status).toBe("win");
      }
      expect(seen.size).toBeGreaterThanOrEqual(3);
    }
  });
});
