// The proofs in ice-road.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./ice-road", async (importOriginal) => {
  const m = await importOriginal<typeof import("./ice-road")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.ICE_ROAD_STAGES.length, 11);
  return { ...m, ICE_ROAD_STAGES: m.ICE_ROAD_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./ice-road.test");
