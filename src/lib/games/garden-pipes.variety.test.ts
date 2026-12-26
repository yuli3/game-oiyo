// The proofs in garden-pipes.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./garden-pipes", async (importOriginal) => {
  const m = await importOriginal<typeof import("./garden-pipes")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PIPES_STAGES.length, 11);
  return { ...m, PIPES_STAGES: m.PIPES_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./garden-pipes.test");
