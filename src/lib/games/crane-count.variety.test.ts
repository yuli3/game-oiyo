// The proofs in crane-count.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./crane-count", async (importOriginal) => {
  const m = await importOriginal<typeof import("./crane-count")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CRANE_STAGES.length, 11);
  return { ...m, CRANE_STAGES: m.CRANE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./crane-count.test");
