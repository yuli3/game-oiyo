// The proofs in dispatch-desk.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./dispatch-desk", async (importOriginal) => {
  const m = await importOriginal<typeof import("./dispatch-desk")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.DISPATCH_STAGES.length, 11);
  return { ...m, DISPATCH_STAGES: m.DISPATCH_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./dispatch-desk.test");
