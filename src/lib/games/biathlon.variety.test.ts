// The proofs in biathlon.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./biathlon", async (importOriginal) => {
  const m = await importOriginal<typeof import("./biathlon")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BIATHLON_STAGES.length, 11);
  return { ...m, BIATHLON_STAGES: m.BIATHLON_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./biathlon.test");
