// The proofs in snack-swing.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./snack-swing", async (importOriginal) => {
  const m = await importOriginal<typeof import("./snack-swing")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SNACK_STAGES.length, 11);
  return { ...m, SNACK_STAGES: m.SNACK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./snack-swing.test");
