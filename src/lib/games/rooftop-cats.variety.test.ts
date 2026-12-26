// The proofs in rooftop-cats.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./rooftop-cats", async (importOriginal) => {
  const m = await importOriginal<typeof import("./rooftop-cats")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CATS_STAGES.length, 11);
  return { ...m, CATS_STAGES: m.CATS_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./rooftop-cats.test");
