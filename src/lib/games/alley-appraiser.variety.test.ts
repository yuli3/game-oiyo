// The proofs in alley-appraiser.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so they must hold for those too.
import { vi } from "vitest";

vi.mock("./alley-appraiser", async (importOriginal) => {
  const m = await importOriginal<typeof import("./alley-appraiser")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.ALLEY_DAYS + 2, 11);
  return { ...m, buildDay: (stage: number) => m.buildDay(stage, vs[Math.max(0, Math.floor(stage))] ?? 1) };
});

await import("./alley-appraiser.test");
