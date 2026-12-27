// The proofs in carton-flip.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./carton-flip", async (importOriginal) => {
  const m = await importOriginal<typeof import("./carton-flip")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CARTON_STAGES.length, 11);
  return { ...m, CARTON_STAGES: m.CARTON_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./carton-flip.test");
