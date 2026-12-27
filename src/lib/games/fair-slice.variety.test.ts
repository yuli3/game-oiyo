// The proofs in fair-slice.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./fair-slice", async (importOriginal) => {
  const m = await importOriginal<typeof import("./fair-slice")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SLICE_STAGES.length, 11);
  return { ...m, SLICE_STAGES: m.SLICE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./fair-slice.test");
