// The checks in patch-dungeon.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./patch-dungeon", async (importOriginal) => {
  const m = await importOriginal<typeof import("./patch-dungeon")>();
  return { ...m, makeFloor: (i: number, v = 0) => m.makeFloor(i, v || V), newRun: (i: number, v = 0) => m.newRun(i, v || V) };
});

await import("./patch-dungeon.test");
