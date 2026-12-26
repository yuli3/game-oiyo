// The proofs in cable-knot.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./cable-knot", async (importOriginal) => {
  const m = await importOriginal<typeof import("./cable-knot")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CABLE_STAGES.length, 11);
  return { ...m, CABLE_STAGES: m.CABLE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./cable-knot.test");
