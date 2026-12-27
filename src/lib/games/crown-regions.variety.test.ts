// The proofs in crown-regions.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new board per stage, so each must still have one answer and fit the curve.
import { vi } from "vitest";

vi.mock("./crown-regions", async (importOriginal) => {
  const m = await importOriginal<typeof import("./crown-regions")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CROWN_STAGES.length, 11);
  return { ...m, CROWN_STAGES: m.CROWN_STAGES.map((_, i) => m.rollCrownStage(i, vs[i])) };
});

await import("./crown-regions.test");
