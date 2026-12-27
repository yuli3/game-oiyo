// The proofs in prism-hop.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./prism-hop", async (importOriginal) => {
  const m = await importOriginal<typeof import("./prism-hop")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.PRISM_STAGES.length, 11);
  return { ...m, PRISM_STAGES: m.PRISM_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./prism-hop.test");
