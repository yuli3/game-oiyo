// The proofs in sell-the-heat.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./sell-the-heat", async (importOriginal) => {
  const m = await importOriginal<typeof import("./sell-the-heat")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.HEAT_STAGES.length, 11);
  return { ...m, HEAT_STAGES: m.HEAT_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./sell-the-heat.test");
