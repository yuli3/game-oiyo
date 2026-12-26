// The proofs in mandu-pleat.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./mandu-pleat", async (importOriginal) => {
  const m = await importOriginal<typeof import("./mandu-pleat")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.MANDU_STAGES.length, 11);
  return { ...m, MANDU_STAGES: m.MANDU_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./mandu-pleat.test");
