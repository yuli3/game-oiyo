// Replays mirror the page east-west (stage-variety). Every stage must keep shortest strokes of the same
// length and number, and the original stroke mirrored must still hold every column.
import { describe, expect, it } from "vitest";
import { ACTS, PUZZLE_COUNT, actVariant, createLine, seedForPuzzle, stepLine, type LineState } from "./doodle-line";
import { shortestWins } from "./variety-search";

const search = (start: LineState) => shortestWins(start, ACTS, stepLine, (s) => `${s.cells.join("")}@${s.tip}`, (s) => s.status);

describe("doodle-line mirrored pages", () => {
  it("keeps the shortest strokes, mirrored, on every stage", () => {
    for (let i = 0; i < PUZZLE_COUNT; i += 1) {
      const seed = seedForPuzzle(i);
      const base = search(createLine(seed));
      const page = createLine(seed, 1);
      const turned = search(page);
      expect(turned.length, `stage ${i + 1}`).toBe(base.length);
      expect(turned.ways, `stage ${i + 1}`).toBe(base.ways);
      const end = base.example!.map((a) => actVariant(a, 1)).reduce((st, a) => stepLine(st, a), page);
      expect(end.status, `stage ${i + 1}`).toBe("win");
    }
  });
});
