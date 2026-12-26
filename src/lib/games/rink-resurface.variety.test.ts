// The proofs in rink-resurface.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./rink-resurface", async (importOriginal) => {
  const m = await importOriginal<typeof import("./rink-resurface")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.RINK_STAGES.length, 11);
  return { ...m, RINK_STAGES: m.RINK_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./rink-resurface.test");
