// The proofs in gulp-hole.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./gulp-hole", async (importOriginal) => {
  const m = await importOriginal<typeof import("./gulp-hole")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.HOLE_STAGES.length, 11);
  return { ...m, HOLE_STAGES: m.HOLE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./gulp-hole.test");
