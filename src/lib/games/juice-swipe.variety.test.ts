// The proofs in juice-swipe.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./juice-swipe", async (importOriginal) => {
  const m = await importOriginal<typeof import("./juice-swipe")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.JUICE_STAGES.length, 11);
  return { ...m, JUICE_STAGES: m.JUICE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./juice-swipe.test");
