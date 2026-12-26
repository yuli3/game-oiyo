// The proofs in twin-rooms.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./twin-rooms", async (importOriginal) => {
  const m = await importOriginal<typeof import("./twin-rooms")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TWIN_STAGES.length, 11);
  return { ...m, TWIN_STAGES: m.TWIN_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./twin-rooms.test");
