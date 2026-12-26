// The proofs in odd-commute.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./odd-commute", async (importOriginal) => {
  const m = await importOriginal<typeof import("./odd-commute")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.COMMUTE_STAGES.length, 11);
  return { ...m, COMMUTE_STAGES: m.COMMUTE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./odd-commute.test");
