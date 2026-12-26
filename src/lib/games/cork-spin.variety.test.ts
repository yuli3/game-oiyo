// The proofs in cork-spin.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./cork-spin", async (importOriginal) => {
  const m = await importOriginal<typeof import("./cork-spin")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CORK_STAGES.length, 11);
  return { ...m, CORK_STAGES: m.CORK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./cork-spin.test");
