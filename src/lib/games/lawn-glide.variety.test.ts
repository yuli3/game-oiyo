// The proofs in lawn-glide.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./lawn-glide", async (importOriginal) => {
  const m = await importOriginal<typeof import("./lawn-glide")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LAWN_STAGES.length, 11);
  return { ...m, LAWN_STAGES: m.LAWN_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./lawn-glide.test");
