// The proofs in hwangtae-dry.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./hwangtae-dry", async (importOriginal) => {
  const m = await importOriginal<typeof import("./hwangtae-dry")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.HWANGTAE_STAGES.length, 11);
  return { ...m, HWANGTAE_STAGES: m.HWANGTAE_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./hwangtae-dry.test");
