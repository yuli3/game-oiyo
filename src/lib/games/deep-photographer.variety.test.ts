// stage-variety: a forged shot for each stage is won in exactly that stage's shortest exposure, by one line only,
// like the hand-made ones (deep-photographer.test.ts checks those with its SOLUTIONS table and the same
// once-per-state search the forge uses).
import { describe, expect, it } from "vitest";
import { ACTIONS, PUZZLE_COUNT, PUZZLE_PAR, createShot, seedForPuzzle, stepShot, type ShotState } from "./deep-photographer";
import { firstShortest } from "./puzzle-forge";
import { shortestWins } from "./variety-search";

const solve = (start: ShotState) => shortestWins(start, ACTIONS, stepShot, (s) => [s.lamp, s.subject, s.predator].join("|"), (s) => s.status);

describe("deep-photographer forged shots", () => {
  it("the par table matches the hand-made stages", () => {
    expect(PUZZLE_PAR).toHaveLength(PUZZLE_COUNT);
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const r = solve(createShot(seedForPuzzle(i)));
      expect(r.length).toBe(PUZZLE_PAR[i]);
    }
  });
  it("forges a new shot with the same shortest exposure and a single shortest line", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const seen = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483, 55, 9_001, 65_537]) {
        const shot = createShot(seedForPuzzle(i), v);
        seen.add(JSON.stringify([shot.lamp, shot.subject, shot.predator, shot.need, shot.seat]));
        expect(shot.seat).toBeLessThan(shot.need);
        expect(shot.puzzleId).toBe(createShot(seedForPuzzle(i)).puzzleId);
        const r = solve(shot);
        expect(r.length).toBe(PUZZLE_PAR[i]);
        expect(firstShortest(shot, ACTIONS, stepShot, (s) => [s.lamp, s.subject, s.predator].join("|"), (s) => s.status)).toEqual([PUZZLE_PAR[i]]);
        expect((r.example ?? []).reduce((s, a) => stepShot(s, a), shot).status).toBe("win");
      }
      expect(seen.size).toBeGreaterThanOrEqual(4);
    }
  });
});
