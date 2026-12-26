// The proofs in sofa-carry.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./sofa-carry", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sofa-carry")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SOFA_STAGES.length, 11);
  return { ...m, SOFA_STAGES: m.SOFA_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./sofa-carry.test");
