// The proofs in candy-mobile.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./candy-mobile", async (importOriginal) => {
  const m = await importOriginal<typeof import("./candy-mobile")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.MOBILE_STAGES.length, 11);
  return { ...m, MOBILE_STAGES: m.MOBILE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./candy-mobile.test");
