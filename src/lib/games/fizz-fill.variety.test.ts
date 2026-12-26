// The proofs in fizz-fill.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./fizz-fill", async (importOriginal) => {
  const m = await importOriginal<typeof import("./fizz-fill")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.FIZZ_STAGES.length, 11);
  return { ...m, FIZZ_STAGES: m.FIZZ_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./fizz-fill.test");
