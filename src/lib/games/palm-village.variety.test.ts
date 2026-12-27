// The proofs in palm-village.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./palm-village", async (importOriginal) => {
  const m = await importOriginal<typeof import("./palm-village")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.VILLAGE_STAGES.length, 11);
  return { ...m, VILLAGE_STAGES: m.VILLAGE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./palm-village.test");
