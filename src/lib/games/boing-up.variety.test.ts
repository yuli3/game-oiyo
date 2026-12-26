// The proofs in boing-up.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./boing-up", async (importOriginal) => {
  const m = await importOriginal<typeof import("./boing-up")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BOING_STAGES.length, 11);
  return { ...m, BOING_STAGES: m.BOING_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./boing-up.test");
