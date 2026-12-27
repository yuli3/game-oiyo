// The proofs in yeontan-relay.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./yeontan-relay", async (importOriginal) => {
  const m = await importOriginal<typeof import("./yeontan-relay")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.YEONTAN_STAGES.length, 11);
  return { ...m, YEONTAN_STAGES: m.YEONTAN_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./yeontan-relay.test");
