// The proofs in cake-thief.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./cake-thief", async (importOriginal) => {
  const m = await importOriginal<typeof import("./cake-thief")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CAKE_STAGES.length, 11);
  return { ...m, CAKE_STAGES: m.CAKE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./cake-thief.test");
