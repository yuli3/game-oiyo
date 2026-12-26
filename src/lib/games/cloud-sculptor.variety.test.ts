// Replays turn the sky (stage-variety). Every stage in all eight turns must keep exactly one shortest
// carving of the same length (the original, turned the same way, still wins) and never start on the stone.
import { describe, expect, it } from "vitest";
import { DIRS, PUZZLE_COUNT, STEP_CAP, STONE, createCloud, dirVariant, seedForPuzzle, stepCloud, type CloudState, type Dir } from "./cloud-sculptor";

function shortest(start: CloudState): Dir[][] {
  const wins: Dir[][] = [];
  const seen = new Set<string>([start.cells.join(",")]);
  const queue: { state: CloudState; path: Dir[] }[] = [{ state: start, path: [] }];
  let limit = Number.POSITIVE_INFINITY;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur.path.length >= limit) continue;
    for (const action of DIRS) {
      const next = stepCloud(cur.state, action);
      if (next === cur.state) continue;
      const path = [...cur.path, action];
      if (next.status === "win") {
        if (path.length < limit) [limit, wins.length] = [path.length, 0];
        if (path.length === limit) wins.push(path);
        continue;
      }
      if (next.status !== "play" || path.length >= limit || seen.has(next.cells.join(","))) continue;
      seen.add(next.cells.join(","));
      queue.push({ state: next, path });
    }
  }
  return wins;
}

describe("cloud-sculptor turned skies", () => {
  it("keeps one shortest carving, turned with the sky, on every stage and turn", () => {
    for (let i = 0; i < PUZZLE_COUNT; i += 1) {
      const seed = seedForPuzzle(i);
      const [base] = shortest(createCloud(seed));
      for (let v = 1; v < 8; v += 1) {
        const sky = createCloud(seed, v);
        expect(sky.cells.includes(STONE) || sky.target.includes(STONE)).toBe(false);
        const wins = shortest(sky);
        // The search keeps the first path into each sky state, so compare lengths and replay the turned answer.
        expect(wins.length, `stage ${i + 1} turn ${v}`).toBe(1);
        expect(wins[0].length, `stage ${i + 1} turn ${v}`).toBe(base.length);
        const end = base.map((d) => dirVariant(d, v)).reduce((st, d) => stepCloud(st, d), sky);
        expect(end.status, `stage ${i + 1} turn ${v}`).toBe("win");
        expect(end.steps).toBeLessThanOrEqual(STEP_CAP);
      }
    }
  });
});
