// The proofs in window-plant.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./window-plant", async (importOriginal) => {
  const m = await importOriginal<typeof import("./window-plant")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PLANT_STAGES.length, 11);
  return { ...m, PLANT_STAGES: m.PLANT_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./window-plant.test");
