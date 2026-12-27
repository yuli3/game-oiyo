// The proofs in stretch-bridge.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./stretch-bridge", async (importOriginal) => {
  const m = await importOriginal<typeof import("./stretch-bridge")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.STRETCH_STAGES.length, 11);
  return { ...m, STRETCH_STAGES: m.STRETCH_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./stretch-bridge.test");
