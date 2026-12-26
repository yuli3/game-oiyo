// The proofs in vacuum-dash.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./vacuum-dash", async (importOriginal) => {
  const m = await importOriginal<typeof import("./vacuum-dash")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.VACUUM_STAGES.length, 11);
  return { ...m, VACUUM_STAGES: m.VACUUM_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./vacuum-dash.test");
