// The proofs in paint-flood.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./paint-flood", async (importOriginal) => {
  const m = await importOriginal<typeof import("./paint-flood")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.FLOOD_STAGES.length, 11);
  return { ...m, FLOOD_STAGES: m.FLOOD_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./paint-flood.test");
