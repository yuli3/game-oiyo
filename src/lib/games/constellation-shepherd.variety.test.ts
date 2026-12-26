// Replays turn the sky (stage-variety). In all eight turns every stage must keep shortest walks of the
// same length and number, and the original walk turned the same way must still seat every star.
import { describe, expect, it } from "vitest";
import { DIRS, PUZZLE_COUNT, STEP_CAP, createConstellation, dirVariant, seedForPuzzle, stepDir, type Dir, type SkyState } from "./constellation-shepherd";

function key(state: SkyState): string {
  const ropes = state.stars.map((s) => `${s.at}:${s.tether ? `${s.tether.axis}${s.tether.fixed}${s.tether.lo}${s.tether.hi}` : "-"}`);
  return [state.shepherd, state.steps, ...ropes].join("|");
}

function shortest(start: SkyState): Dir[][] {
  const wins: Dir[][] = [];
  const seen = new Set<string>([key(start)]);
  const queue: { state: SkyState; path: Dir[] }[] = [{ state: start, path: [] }];
  let limit = Number.POSITIVE_INFINITY;
  for (let head = 0; head < queue.length; head += 1) {
    const cur = queue[head];
    if (cur.path.length >= limit) continue;
    for (const dir of DIRS) {
      const next = stepDir(cur.state, dir);
      if (next === cur.state) continue;
      const path = [...cur.path, dir];
      if (next.status === "win") {
        if (path.length < limit) [limit, wins.length] = [path.length, 0];
        if (path.length === limit) wins.push(path);
        continue;
      }
      if (next.status !== "play" || seen.has(key(next))) continue;
      seen.add(key(next));
      queue.push({ state: next, path });
    }
  }
  return wins;
}

describe("constellation-shepherd turned skies", () => {
  it("keeps the shortest walks, turned with the sky, on every stage and turn", () => {
    for (let i = 0; i < PUZZLE_COUNT; i += 1) {
      const seed = seedForPuzzle(i);
      const base = shortest(createConstellation(seed));
      for (let v = 1; v < 8; v += 1) {
        const sky = createConstellation(seed, v);
        const wins = shortest(sky);
        expect(wins.length, `stage ${i + 1} turn ${v}`).toBe(base.length);
        expect(wins[0].length, `stage ${i + 1} turn ${v}`).toBe(base[0].length);
        const end = base[0].map((d) => dirVariant(d, v)).reduce((st, d) => stepDir(st, d), sky);
        expect(end.status, `stage ${i + 1} turn ${v}`).toBe("win");
        expect(end.steps).toBeLessThanOrEqual(STEP_CAP);
      }
    }
  });
});
