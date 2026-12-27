// The proofs in lily-loop.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./lily-loop", async (importOriginal) => {
  const m = await importOriginal<typeof import("./lily-loop")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.LILY_STAGES.length, 11);
  return { ...m, LILY_STAGES: m.LILY_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./lily-loop.test");
