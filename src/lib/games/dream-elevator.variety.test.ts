// stage-variety: a forged dream for each stage is ridden in exactly that stage's shortest ride, by one line only,
// counted the way dream-elevator.test.ts counts its hand-made stages (each state visited once).
import { describe, expect, it } from "vitest";
import { ACTS, PUZZLE_COUNT, PUZZLE_PAR, createDream, seedForPuzzle, stepDream, type DreamState } from "./dream-elevator";
import { firstShortest } from "./puzzle-forge";
import { shortestWins } from "./variety-search";

const key = (s: DreamState) => [s.floor, s.hand ?? "-", s.slots.map((x) => x ?? "-").join(","), s.laws.map((x) => x ?? "-").join(",")].join("|");
const lines = (start: DreamState) => firstShortest(start, ACTS, stepDream, key, (s) => s.status);

describe("dream-elevator forged dreams", () => {
  it("the par table matches the hand-made stages", () => {
    expect(PUZZLE_PAR).toHaveLength(PUZZLE_COUNT);
    for (let i = 0; i < PUZZLE_COUNT; i++) expect(lines(createDream(seedForPuzzle(i)))).toEqual([PUZZLE_PAR[i]]);
  });
  it("forges a new dream with the same shortest ride and a single shortest line", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const seen = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483, 55, 9_001, 65_537]) {
        const dream = createDream(seedForPuzzle(i), v);
        seen.add(JSON.stringify([dream.slots, dream.seals]));
        expect(dream.puzzleId).toBe(createDream(seedForPuzzle(i)).puzzleId);
        expect(lines(dream)).toEqual([PUZZLE_PAR[i]]);
        const r = shortestWins(dream, ACTS, stepDream, key, (s) => s.status);
        expect((r.example ?? []).reduce((s, a) => stepDream(s, a), dream).status).toBe("win");
      }
      expect(seen.size).toBeGreaterThanOrEqual(PUZZLE_PAR[i] === 11 ? 3 : 4);
    }
  });
});
