// The proofs in vine-leap.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./vine-leap", async (importOriginal) => {
  const m = await importOriginal<typeof import("./vine-leap")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.VINE_STAGES.length, 11);
  return { ...m, VINE_STAGES: m.VINE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./vine-leap.test");
