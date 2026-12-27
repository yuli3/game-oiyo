// The proofs in screw-jam.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./screw-jam", async (importOriginal) => {
  const m = await importOriginal<typeof import("./screw-jam")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.SCREW_STAGES.length, 11);
  return { ...m, SCREW_STAGES: m.SCREW_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./screw-jam.test");
