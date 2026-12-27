// The proofs in avalanche-rescue.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./avalanche-rescue", async (importOriginal) => {
  const m = await importOriginal<typeof import("./avalanche-rescue")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.RESCUE_STAGES.length, 11);
  return { ...m, RESCUE_STAGES: m.RESCUE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./avalanche-rescue.test");
