// The proofs in chestnut-roast.test.ts, run again on freshly rolled boards (stage-variety):
// every play rolls a new layout per stage, so the bots must clear those too.
import { vi } from "vitest";

vi.mock("./chestnut-roast", async (importOriginal) => {
  const m = await importOriginal<typeof import("./chestnut-roast")>();
  const { sampleVariants } = await import("./stage-variety");
  const vs = sampleVariants(m.CHESTNUT_STAGES.length, 11);
  return { ...m, CHESTNUT_STAGES: m.CHESTNUT_STAGES.map((_, i) => m.buildStage(i, vs[i])) };
});

await import("./chestnut-roast.test");
