// stage-variety: a forged room for each stage is won in exactly that stage's shortest sentence, by one line only,
// like the hand-made ones (sentence-dungeon.test.ts checks those with its SOLUTIONS table).
import { describe, expect, it } from "vitest";
import { ACTS, PUZZLE_COUNT, PUZZLE_PAR, createRoom, seedForPuzzle, stepRoom, type RoomState } from "./sentence-dungeon";
import { shortestWins } from "./variety-search";

const solve = (start: RoomState) => shortestWins(start, ACTS, stepRoom, (s) => s.cells.join(""), (s) => s.status);

describe("sentence-dungeon forged rooms", () => {
  it("the par table matches the hand-made stages", () => {
    expect(PUZZLE_PAR).toHaveLength(PUZZLE_COUNT);
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const r = solve(createRoom(seedForPuzzle(i)));
      expect(r.length).toBe(PUZZLE_PAR[i]);
      expect(r.ways).toBe(1);
    }
  });
  it("forges a new room with the same shortest sentence and a single shortest line", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const seen = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483]) {
        const room = createRoom(seedForPuzzle(i), v);
        seen.add(room.cells.join("") + room.goal.join(""));
        expect(room.puzzleId).toBe(createRoom(seedForPuzzle(i)).puzzleId);
        const r = solve(room);
        expect(r.length).toBe(PUZZLE_PAR[i]);
        expect(r.ways).toBe(1);
        const end = (r.example ?? []).reduce((s, a) => stepRoom(s, a), room);
        expect(end.status).toBe("win");
      }
      // Stage 4's five-word room is the only room of that length, so it stays.
      if (PUZZLE_PAR[i] < 5) expect(seen.size).toBeGreaterThanOrEqual(3);
    }
  });
});
