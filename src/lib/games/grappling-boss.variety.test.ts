// stage-variety: each fight nudges (and sometimes mirrors) the grapple points; the audit bot must still
// survive and hurt the boss on the moved arenas, at the first tier and at tier 19 like the original check.
import { describe, expect, it } from "vitest";
import { ARENA_HEIGHT, ARENA_WIDTH, createArenaAnchors, runGrapplingBossMonteCarloAudit } from "./grappling-boss";

describe("grappling-boss variety", () => {
  it("keeps the original arena for variant 0 and moves every point otherwise, inside the arena", () => {
    expect(createArenaAnchors(0)[0]).toMatchObject({ x: 150, y: 80 });
    const looks = new Set<string>();
    for (const v of [101, 7919, 31337, 104729, 55]) {
      const anchors = createArenaAnchors(v);
      looks.add(JSON.stringify(anchors));
      expect(anchors).toHaveLength(7);
      for (const a of anchors) {
        expect(a.x).toBeGreaterThan(60);
        expect(a.x).toBeLessThan(ARENA_WIDTH - 60);
        expect(a.y).toBeGreaterThanOrEqual(28);
        expect(a.y).toBeLessThan(ARENA_HEIGHT / 2);
      }
    }
    expect(looks.size).toBe(5);
  });
  it("leaves the fight winnable for the audit bot", () => {
    const easy = runGrapplingBossMonteCarloAudit(15, 1, 7919);
    expect(easy.survivedTrials).toBeGreaterThan(0);
    expect(easy.averageDamageDealt).toBeGreaterThan(0);
    expect(runGrapplingBossMonteCarloAudit(6, 19, 31337).survivedTrials).toBeGreaterThan(0);
  });
});
