// The proofs in bridge-walk.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bridge-walk", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bridge-walk")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BRIDGE_STAGES.length, 11);
  return { ...m, BRIDGE_STAGES: m.BRIDGE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./bridge-walk.test");
