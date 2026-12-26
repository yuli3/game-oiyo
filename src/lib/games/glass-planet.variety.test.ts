// stage-variety: a turned planet (one of the cube's symmetries) keeps the stage's shortest walk length and its
// single shortest line; the walker just starts on another corner and heads other ways.
import { describe, expect, it } from "vitest";
import { PUZZLE_COUNT, createGlassPlanet, seedForPuzzle, stepAxis, type AxisBit, type PlanetState } from "./glass-planet";
import { shortestWins } from "./variety-search";

const BITS: readonly AxisBit[] = [1, 2, 4];
const solve = (s: PlanetState) => shortestWins(s, BITS, stepAxis, (x) => String(x.outer), (x) => x.status);

describe("glass-planet turned boards", () => {
  it("keeps the shortest walk and its single line on every turn", () => {
    for (let i = 0; i < PUZZLE_COUNT; i++) {
      const base = solve(createGlassPlanet(seedForPuzzle(i)));
      const looks = new Set<string>();
      for (const v of [101, 7919, 31337, 104729, 2_147_483, 55]) {
        const planet = createGlassPlanet(seedForPuzzle(i), v);
        looks.add(JSON.stringify([planet.outer, planet.outerTags, planet.innerTags, planet.outerEdges, planet.innerEdges]));
        expect(planet.status).toBe("play");
        expect(planet.outerTags[planet.outer]).not.toBe("exit");
        const r = solve(planet);
        expect(r.length).toBe(base.length);
        expect(r.ways).toBe(base.ways);
        expect((r.example ?? []).reduce((s, b) => stepAxis(s, b), planet).status).toBe("win");
      }
      expect(looks.size).toBeGreaterThanOrEqual(4);
    }
  });
});
