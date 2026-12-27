// The proofs in tug-of-war.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./tug-of-war", async (importOriginal) => {
  const m = await importOriginal<typeof import("./tug-of-war")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.TUG_STAGES.length, 11);
  return { ...m, TUG_STAGES: m.TUG_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./tug-of-war.test");
