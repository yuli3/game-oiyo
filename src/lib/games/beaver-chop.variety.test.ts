// The proofs in beaver-chop.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./beaver-chop", async (importOriginal) => {
  const m = await importOriginal<typeof import("./beaver-chop")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CHOP_STAGES.length, 11);
  return { ...m, CHOP_STAGES: m.CHOP_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./beaver-chop.test");
