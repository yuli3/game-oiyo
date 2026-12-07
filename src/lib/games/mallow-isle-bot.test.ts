import { describe, expect, it } from "vitest";
import { ISLAND_RADIUS, applyIsleTool, createDefaultMallowSave, type IsleTool, type MallowIsleSave } from "./mallow-isle";
import { ISLE_GOALS, ISLE_GOAL_COUNT, isleGoalValue, nextIsleGoalToClear } from "./mallow-isle-goals";

// Goal bot (2026-12-07, indie bar 8): plays the island through applyIsleTool, the same move the
// component makes on every press, and clears the goals in the order the HUD shows them.

function clearGoals(cleared: number[], save: MallowIsleSave): number[] {
  const list = [...cleared];
  for (;;) {
    const index = nextIsleGoalToClear(list, save);
    if (index < 0) return list;
    list.push(index);
  }
}

const TOOL_FOR = { trees: "tree", flowers: "flowers", benches: "bench", decorations: "flowers", cozy: "bench", sculpted: "raise" } as const;

/** Island points in a spiral from the middle, so placements fill inward first. */
function spots(): [number, number][] {
  const out: [number, number][] = [];
  for (let z = -ISLAND_RADIUS; z <= ISLAND_RADIUS; z += 0.8)
    for (let x = -ISLAND_RADIUS; x <= ISLAND_RADIUS; x += 0.8) if (Math.hypot(x, z) < ISLAND_RADIUS - 1.4) out.push([x, z]);
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
}

describe("mallow isle goal bot", () => {
  it("clears all 20 island goals with player moves", () => {
    let save = createDefaultMallowSave();
    let cleared: number[] = [];
    const points = spots();
    let moves = 0;
    let sculptStep = 0;
    while (cleared.length < ISLE_GOAL_COUNT && moves < 5000) {
      const goal = ISLE_GOALS[cleared.length];
      const tool: IsleTool = TOOL_FOR[goal.metric];
      if (tool === "raise") {
        // Alternate raise and lower around a ring so the ground keeps changing.
        const [x, z] = points[(sculptStep * 7) % 120];
        const step = applyIsleTool(save, sculptStep % 2 === 0 ? "raise" : "lower", x, z, `b${moves}`);
        sculptStep += 1;
        save = step.save;
      } else {
        const spot = points.find(([x, z]) => applyIsleTool(save, tool, x, z, "probe").result === "placed");
        expect(spot, `room for a ${tool} at goal ${cleared.length + 1}`).toBeDefined();
        save = applyIsleTool(save, tool, spot![0], spot![1], `b${moves}`).save;
      }
      moves += 1;
      cleared = clearGoals(cleared, save);
    }
    expect(cleared).toHaveLength(ISLE_GOAL_COUNT);
    expect(cleared).toEqual(ISLE_GOALS.map((_, i) => i));
    for (const [i, goal] of ISLE_GOALS.entries()) expect(isleGoalValue(save, goal.metric), `goal ${i + 1}`).toBeGreaterThanOrEqual(goal.target);
    expect(moves).toBeLessThan(400);
  });

  it("random pressing for a while does not clear them all", () => {
    const tools: IsleTool[] = ["raise", "lower", "tree", "flowers", "bench", "erase"];
    // 20 runs of 120 random presses per seed. Measured 2026-12-07/08: no run clears all 20 goals on any of these
    // seeds, and the best run reaches 13-15 goals. A change that made the goals fall to random play fails here.
    for (const start of [7, 1, 42, 99, 2026]) {
      let seed = start;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      let fullRuns = 0;
      let best = 0;
      for (let run = 0; run < 20; run += 1) {
        let save = createDefaultMallowSave();
        let cleared: number[] = [];
        for (let move = 0; move < 120; move += 1) {
          const tool = tools[Math.floor(rand() * tools.length)];
          const x = (rand() * 2 - 1) * ISLAND_RADIUS;
          const z = (rand() * 2 - 1) * ISLAND_RADIUS;
          save = applyIsleTool(save, tool, x, z, `r${run}-${move}`).save;
          cleared = clearGoals(cleared, save);
        }
        if (cleared.length >= ISLE_GOAL_COUNT) fullRuns += 1;
        best = Math.max(best, cleared.length);
      }
      expect(fullRuns, `seed ${start}: random runs that cleared every goal`).toBe(0);
      expect(best, `seed ${start}: most goals in one random run`).toBeLessThanOrEqual(15);
    }
  });

  it("reports why a move is blocked", () => {
    const save = createDefaultMallowSave();
    expect(applyIsleTool(save, "tree", ISLAND_RADIUS - 0.5, 0, "x").result).toBe("shore");
    expect(applyIsleTool(save, "tree", -5.6, 2.5, "x").result).toBe("crowded");
    expect(applyIsleTool(save, "raise", ISLAND_RADIUS, 0, "x").result).toBe("shore");
    expect(applyIsleTool(save, "erase", 0, -9, "x").result).toBe("none");
  });
});
