// The proofs in ogokbap-sort.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./ogokbap-sort", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ogokbap-sort")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.OGOK_STAGES.length, 11);
  return { ...m, OGOK_STAGES: m.OGOK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./ogokbap-sort.test");
