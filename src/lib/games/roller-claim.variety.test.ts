// The proofs in roller-claim.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./roller-claim", async (importOriginal) => {
  const m = await importOriginal<typeof import("./roller-claim")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.ROLLER_STAGES.length, 11);
  return { ...m, ROLLER_STAGES: m.ROLLER_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./roller-claim.test");
