// The proofs in bounce-down.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./bounce-down", async (importOriginal) => {
  const m = await importOriginal<typeof import("./bounce-down")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.BOUNCE_STAGES.length, 11);
  return { ...m, BOUNCE_STAGES: m.BOUNCE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./bounce-down.test");
