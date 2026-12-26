// The proofs in upside-dash.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./upside-dash", async (importOriginal) => {
  const m = await importOriginal<typeof import("./upside-dash")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.UPSIDE_STAGES.length, 11);
  return { ...m, UPSIDE_STAGES: m.UPSIDE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./upside-dash.test");
