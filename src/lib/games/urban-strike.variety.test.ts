// stage-variety: each match reshuffles the enemy squad's spawns, callsigns, ranges and pace; 0 is the original.
import { describe, expect, it } from "vitest";
import { urbanStrikeSquad } from "./urban-strike";

const sorted = (a: number[]) => [...a].sort((x, y) => x - y);

describe("urban-strike squad variety", () => {
  it("keeps the original line-up for variant 0", () => {
    expect(urbanStrikeSquad(0)).toEqual({ spawn: [0, 1, 2, 3, 4, 5], name: [0, 1, 2, 3, 4, 5], range: [0, 1, 2, 3, 4, 5], pace: [0, 1, 2, 0, 1, 2], strafe: [-1, 1, -1, 1, -1, 1], aimPhase: 0 });
  });
  it("only reshuffles: every spawn, name and range once, the same pace and strafe mix", () => {
    for (const v of [7919, 31337, 104729, 2_147_483, 55]) {
      const s = urbanStrikeSquad(v);
      expect(sorted(s.spawn)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(sorted(s.name)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(sorted(s.range)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(sorted(s.pace)).toEqual([0, 0, 1, 1, 2, 2]);
      expect(sorted(s.strafe)).toEqual([-1, -1, -1, 1, 1, 1]);
      expect(s.aimPhase).toBeGreaterThanOrEqual(0);
      expect(s.aimPhase).toBeLessThan(6.3);
    }
  });
  it("gives different matches different line-ups", () => {
    const seen = new Set(Array.from({ length: 30 }, (_, k) => urbanStrikeSquad(101 + k * 37).spawn.join()));
    expect(seen.size).toBeGreaterThan(15);
  });
});
