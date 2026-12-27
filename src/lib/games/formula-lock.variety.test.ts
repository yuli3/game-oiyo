// The proofs in formula-lock.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./formula-lock", async (importOriginal) => {
  const m = await importOriginal<typeof import("./formula-lock")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LOCK_STAGES.length, 11);
  return { ...m, LOCK_STAGES: m.LOCK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./formula-lock.test");
