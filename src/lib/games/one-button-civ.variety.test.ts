// The checks in one-button-civ.test.ts, run again on a different random board per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./one-button-civ", async (importOriginal) => {
  const m = await importOriginal<typeof import("./one-button-civ")>();
  return { ...m, makeIsland: (i: number, v = 0) => m.makeIsland(i, v || V), newCiv: (i: number, v = 0) => m.newCiv(i, v || V) };
});

await import("./one-button-civ.test");
