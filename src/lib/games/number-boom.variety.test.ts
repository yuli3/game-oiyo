// The proofs in number-boom.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./number-boom", async (importOriginal) => {
  const m = await importOriginal<typeof import("./number-boom")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BOOM_STAGES.length, 11);
  return { ...m, BOOM_STAGES: m.BOOM_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./number-boom.test");
