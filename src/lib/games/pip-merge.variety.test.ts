// The proofs in pip-merge.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./pip-merge", async (importOriginal) => {
  const m = await importOriginal<typeof import("./pip-merge")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PIP_STAGES.length, 11);
  return { ...m, PIP_STAGES: m.PIP_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./pip-merge.test");
