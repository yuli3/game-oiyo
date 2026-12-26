// The checks in untranslatable-creature.test.ts, run again on a different random song per stage (stage-variety).
import { vi } from "vitest";

const V = 7919;
vi.mock("./untranslatable-creature", async (importOriginal) => {
  const m = await importOriginal<typeof import("./untranslatable-creature")>();
  return { ...m, makeStage: (i: number, v = 0) => m.makeStage(i, v || V), newRun: (i: number, v = 0) => m.newRun(i, v || V) };
});

await import("./untranslatable-creature.test");
