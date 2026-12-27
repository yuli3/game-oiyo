// stage-variety: a turned dungeon (one of the cube's symmetries) keeps the stage's shortest line length and the
// number of shortest lines; the hero just starts in another room and the slices to turn are others.
import { describe, expect, it } from "vitest";
import { PUZZLE_COUNT, applyMove, createReverseDungeon, seedForPuzzle, type Axis, type DungeonState, type Move } from "./reverse-dungeon";
import { shortestWins } from "./variety-search";

const MOVES: Move[] = ["step"];
for (const axis of ["x", "y", "z"] as Axis[]) for (const layer of [0, 1] as const) for (const turn of [1, -1] as const) MOVES.push({ axis, layer, turn });
const solve = (s: DungeonState) => shortestWins(s, MOVES, applyMove, (x) => JSON.stringify([x.rooms, x.tags, x.hero, x.cameFrom]), (x) => x.status);

describe("reverse-dungeon turned boards", () => {
  it("keeps the shortest line and how many there are on every turn", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const base = solve(createReverseDungeon(seedForPuzzle(i)));
      expect(base.length).toBeLessThan(Number.POSITIVE_INFINITY);
      const looks = new Set<string>();
      for (const v of [101, 7919, 31337, 104729]) {
        const dungeon = createReverseDungeon(seedForPuzzle(i), v);
        looks.add(JSON.stringify([dungeon.rooms, dungeon.tags, dungeon.hero]));
        expect(dungeon.status).toBe("play");
        const r = solve(dungeon);
        expect(r.length).toBe(base.length);
        expect(r.ways).toBe(base.ways);
        expect((r.example ?? []).reduce(applyMove, dungeon).status).toBe("win");
      }
      expect(looks.size).toBeGreaterThanOrEqual(3);
    }
  });
});
