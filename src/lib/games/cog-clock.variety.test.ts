// The proofs in cog-clock.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./cog-clock", async (importOriginal) => {
  const m = await importOriginal<typeof import("./cog-clock")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.COG_STAGES.length, 11);
  return { ...m, COG_STAGES: m.COG_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./cog-clock.test");
