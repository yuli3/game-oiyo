// The proofs in draft-manor.test.ts, run again on freshly rolled manors (stage-variety):
// every play rolls a new manor per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./draft-manor", async (importOriginal) => {
  const m = await importOriginal<typeof import("./draft-manor")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.MANOR_STAGES.length, 11);
  return { ...m, MANOR_STAGES: m.MANOR_STAGES.map((_, i) => m.rollManorStage(i, vs[i])) };
});

await import("./draft-manor.test");
