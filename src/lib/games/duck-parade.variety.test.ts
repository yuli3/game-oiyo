// The proofs in duck-parade.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./duck-parade", async (importOriginal) => {
  const m = await importOriginal<typeof import("./duck-parade")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.DUCK_STAGES.length, 11);
  return { ...m, DUCK_STAGES: m.DUCK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./duck-parade.test");
