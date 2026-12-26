// Replays mirror the wings (stage-variety). Every approach must keep shortest landings of the same length and
// number, and the original landing with bank moves mirrored must still touch down.
import { describe, expect, it } from "vitest";
import { ACTIONS, PUZZLE_COUNT, actionVariant, createPilot, seedForPuzzle, stepPilot, type PilotState } from "./blind-pilot";
import { shortestWins } from "./variety-search";

const search = (start: PilotState) => shortestWins(start, ACTIONS, stepPilot, (s) => [s.pitch, s.bank, s.power, s.steps].join("|"), (s) => s.status);

describe("blind-pilot mirrored approaches", () => {
  it("keeps the shortest landings, mirrored, on every stage", () => {
    for (let i = 0; i < PUZZLE_COUNT; i += 1) {
      const seed = seedForPuzzle(i);
      const base = search(createPilot(seed));
      const sky = createPilot(seed, 1);
      const turned = search(sky);
      expect(turned.length, `stage ${i + 1}`).toBe(base.length);
      expect(turned.ways, `stage ${i + 1}`).toBe(base.ways);
      const end = base.example!.map((a) => actionVariant(a, 1)).reduce((st, a) => stepPilot(st, a), sky);
      expect(end.status, `stage ${i + 1}`).toBe("win");
    }
  });
});
