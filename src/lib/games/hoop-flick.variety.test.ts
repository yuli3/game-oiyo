// The proofs in hoop-flick.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./hoop-flick", async (importOriginal) => {
  const m = await importOriginal<typeof import("./hoop-flick")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.HOOP_STAGES.length, 11);
  return { ...m, HOOP_STAGES: m.HOOP_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./hoop-flick.test");
