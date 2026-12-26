// The proofs in bee-lines.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bee-lines", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bee-lines")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BEE_STAGES.length, 11);
  return { ...m, BEE_STAGES: m.BEE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./bee-lines.test");
