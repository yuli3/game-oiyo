// The proofs in ice-climb.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./ice-climb", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ice-climb")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CLIMB_STAGES.length, 11);
  return { ...m, CLIMB_STAGES: m.CLIMB_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./ice-climb.test");
