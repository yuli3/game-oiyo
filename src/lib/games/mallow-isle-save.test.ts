import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MALLOW_ISLE_SAVE_KEY,
  applyIsleTool,
  createDefaultMallowSave,
  loadMallowIsle,
  storeMallowIsle,
  type MallowIsleSave,
} from "./mallow-isle";
import { ISLE_GOAL_COUNT, ISLE_GOAL_SLUG, nextIsleGoalToClear } from "./mallow-isle-goals";
import { loadClearedStages, markStageCleared, stageKey } from "./stage-progress";

// Reload proof (2026-12-07): the scene mounts with loadMallowIsle() and loadClearedStages(), and writes with
// storeMallowIsle() and markStageCleared(). A sculpted island and its goal progress must come back after a reload.

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** One play session as the scene runs it: load, press tools, clear goals as they are met, save. */
function playSession(): { save: MallowIsleSave; cleared: number[] } {
  let save = loadMallowIsle();
  let cleared = loadClearedStages(ISLE_GOAL_SLUG, ISLE_GOAL_COUNT);
  const presses: Array<[Parameters<typeof applyIsleTool>[1], number, number]> = [
    ["raise", 0, 0], ["raise", 0, 0], ["raise", 2, 2], ["lower", -3, -2],
    ["tree", 3, 6], ["tree", -8, 5], ["flowers", 1, -3], ["bench", 8, 3],
  ];
  presses.forEach(([tool, x, z], i) => {
    save = applyIsleTool(save, tool, x, z, `s-${i}`).save;
    for (let index = nextIsleGoalToClear(cleared, save); index >= 0; index = nextIsleGoalToClear(cleared, save)) {
      cleared = markStageCleared(ISLE_GOAL_SLUG, index, ISLE_GOAL_COUNT);
    }
  });
  storeMallowIsle(save);
  return { save, cleared };
}

describe("mallow isle reload", () => {
  it("brings back the sculpted island and goal progress after a reload", () => {
    const fresh = createDefaultMallowSave();
    const before = playSession();
    expect(before.save.heights).not.toEqual(fresh.heights);
    expect(before.save.decorations.length).toBeGreaterThan(fresh.decorations.length);
    expect(before.cleared.length).toBeGreaterThan(0);
    expect(store.has(MALLOW_ISLE_SAVE_KEY)).toBe(true);
    expect(store.has(stageKey(ISLE_GOAL_SLUG))).toBe(true);

    // Reload: a fresh mount reads only what storage holds.
    const island = loadMallowIsle();
    const goals = loadClearedStages(ISLE_GOAL_SLUG, ISLE_GOAL_COUNT);
    expect(island.heights).toEqual(before.save.heights);
    expect(island.decorations).toEqual(before.save.decorations);
    expect(island.sculpted).toBe(before.save.sculpted);
    expect(island.cozy).toBe(before.save.cozy);
    expect(goals).toEqual(before.cleared);
    // The goal step after the reload does not clear anything twice.
    expect(nextIsleGoalToClear(goals, island)).toBe(-1);
  });

  it("keeps old v1 saves and rejects broken ones", () => {
    const old = createDefaultMallowSave();
    // An island saved before the comfort value was stored still loads, and comfort is recomputed.
    const { cozy: _cozy, ...withoutCozy } = applyIsleTool(old, "raise", 0, 0, "o").save;
    store.set(MALLOW_ISLE_SAVE_KEY, JSON.stringify(withoutCozy));
    const loaded = loadMallowIsle();
    expect(loaded.heights).toEqual(withoutCozy.heights);
    expect(loaded.sculpted).toBe(1);
    expect(loaded.cozy).toBeGreaterThan(0);

    for (const broken of ["{not json", JSON.stringify({ ...old, version: 2 }), JSON.stringify({ ...old, heights: old.heights.map(() => 99) })]) {
      store.set(MALLOW_ISLE_SAVE_KEY, broken);
      expect(loadMallowIsle()).toEqual(createDefaultMallowSave());
    }
  });

  it("plays on when storage is blocked", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => { throw new Error("blocked"); },
        setItem: () => { throw new Error("blocked"); },
      },
    });
    expect(loadMallowIsle()).toEqual(createDefaultMallowSave());
    expect(() => storeMallowIsle(createDefaultMallowSave())).not.toThrow();
  });
});
